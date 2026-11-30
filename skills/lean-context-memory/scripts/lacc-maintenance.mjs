// UR-4 M2: reviewed maintenance candidate, using existing recovery transactions.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { git,gitText,localPath,privateStore,topicPaths,topicLines,parseFact,verifySources,LIMITS,conflicts } from './lacc-core.mjs';
import { createVerificationBudget } from './lacc-verification-budget.mjs';
import { transactionPreview,transactionApply } from './lacc-transaction.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const HEAD=/^[a-f0-9]{40}$/;
const decode=b=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b);
function head(root){
  const result=git(root,['rev-parse','--verify','HEAD']);
  const value=result.ok?gitText(result):'';
  if(!HEAD.test(value))throw Error('Git HEAD required for Node maintenance');
  return value;
}
function topics(root){
  let total=0;const rows=[];
  for(const absolute of topicPaths(root)){
    const target=path.relative(root,absolute).split(path.sep).join('/');
    if(!/^memory\/topics\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.md$/.test(target))throw Error('unsupported maintenance topic path');
    const file=localPath(root,target),stat=fs.statSync(file);
    if(rows.length>=128||!stat.isFile()||stat.size>LIMITS.topicBytes||total+stat.size>LIMITS.scanBytes)throw Error('maintenance inventory budget exceeded');
    const bytes=fs.readFileSync(file);
    total+=bytes.length;
    if(bytes.length>LIMITS.topicBytes||total>LIMITS.scanBytes)throw Error('maintenance inventory budget exceeded');
    rows.push({target,bytes,text:decode(bytes),before:hash(bytes)});
  }
  return rows;
}
// Preserve every original line ending and all non-selected bytes.
const rawLines=text=>(text.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g)??[]).filter(Boolean);
const ending=line=>line.match(/(?:\r\n|\r|\n)$/)?.[0]??'';
function verifyReviewed(root,revision,facts){
  if(head(root)!==revision)throw Error('HEAD changed during maintenance');
  if(!facts.length)return;
  const guard=createVerificationBudget({verifyMs:30000,maxGitCalls:2048,maxSourceBytes:33554432,maxSourceFiles:1024});
  guard.begin(root);
  const verified=verifySources(root,facts,{guard});
  guard.finish(root);
  if(facts.some(f=>!verified.has(f.location)||verified.get(f.location).length))throw Error('selected source must be tracked, committed and unchanged before revalidation');
  if(head(root)!==revision)throw Error('HEAD changed during maintenance');
}
export function planMaintenance(root,{command,topic,lines=[],reviewed=false}={}){
  if(!['compact','revalidate'].includes(command))throw Error('maintenance requires compact or revalidate');
  if(command==='revalidate'&&(!reviewed||typeof topic!=='string'||!lines.length))throw Error('revalidate requires --topic, --line and explicit --reviewed');
  if(command==='compact'&&(topic!==undefined||lines.length))throw Error('compact does not accept selected lines');
  const selected=[...new Set(lines)].sort((a,b)=>a-b);
  if(selected.some(n=>!Number.isSafeInteger(n)||n<1)||selected.length>128)throw Error('invalid selected line numbers');
  const revision=head(root),originals=topics(root),changed=[],facts=[],allFacts=[];
  for(const row of originals){
    const candidates=new Map(topicLines(row.text));
    for(const [n,line] of candidates)try{allFacts.push({...parseFact(line),location:row.target+':'+n});}catch{}
    if(command==='compact'){
      const seen=new Set(),remove=new Set();
      for(const [n,line] of candidates){
        try{parseFact(line);}catch{continue;}
        const key=line.trim();
        if(seen.has(key))remove.add(n);
        seen.add(key);
      }
      if(remove.size){
        const bytes=Buffer.from(rawLines(row.text).filter((_,i)=>!remove.has(i+1)).join(''));
        changed.push({target:row.target,before:row.before,after:hash(bytes),bytes,lines:[...remove]});
      }
    }else if(row.target==='memory/topics/'+topic){
      const raw=rawLines(row.text);
      for(const n of selected){
        if(!candidates.has(n)||!raw[n-1])throw Error('selected line is not a durable fact');
        const fact=parseFact(candidates.get(n));
        if(fact.sources.some(source=>source.startsWith('memory/')))throw Error('canonical memory cannot be a revalidation source');
        facts.push({...fact,revision,location:row.target+':'+n});
        const tick=String.fromCharCode(96);
        raw[n-1]=fact.fact+' | source: '+fact.sources.map(s=>tick+s+tick).join(', ')+' | verified: '+tick+revision+tick+(fact.key?' | key: '+fact.key:'')+ending(raw[n-1]);
      }
      const bytes=Buffer.from(raw.join(''));
      if(hash(bytes)!==row.before)changed.push({target:row.target,before:row.before,after:hash(bytes),bytes,lines:selected});
    }
  }
  if(command==='revalidate'&&facts.length!==selected.length)throw Error('missing or unsafe selected topic');
  const keyedConflicts=conflicts(allFacts);
  if(facts.some(f=>f.key&&keyedConflicts.has(f.key)))throw Error('keyed conflict requires manual semantic resolution before revalidation');
  verifyReviewed(root,revision,facts);
  const record={schema:'lacc.maintenance.v1',command,topic:topic??null,lines:selected,head:revision,
    originals:originals.map(({target,before})=>({target,before})),
    files:changed.map(({target,before,after,lines})=>({target,before,after,lines}))};
  const expect=hash(Buffer.from(JSON.stringify(record)));
  return {record,expect,changed,facts};
}
export function maintain(root,options){
  const plan=planMaintenance(root,options);
  const result={status:'preview',...plan.record,expect:plan.expect,reviewed:false,
    note:'Preview only; no canonical mutation. Review exact duplicates or source semantics before applying.'};
  if(!options.apply)return result;
  if(!options.reviewed||options.expect!==plan.expect)throw Error('apply requires --reviewed and exact --expect from fresh preview');
  if(!plan.changed.length)return {...result,status:'no-changes',reviewed:true};
  const folder='.lacc-proposals/maintenance-'+plan.expect;
  const tracked=git(root,['ls-files','-z','--',folder]);
  if(!tracked.ok||tracked.stdout.length)throw Error('private maintenance proposal path is tracked or unavailable');
  privateStore(root,'.lacc-proposals');
  fs.mkdirSync(localPath(root,folder));
  const entries=[];
  for(const [i,row] of plan.changed.entries()){
    const proposal=folder+'/'+i+'.md';
    fs.writeFileSync(localPath(root,proposal),row.bytes,{flag:'wx',mode:0o600});
    entries.push({target:row.target,proposal});
  }
  const manifest=folder+'/plan.json';
  fs.writeFileSync(localPath(root,manifest),JSON.stringify({schema:1,files:entries})+'\n',{flag:'wx',mode:0o600});
  // Verify the complete reviewed plan before handing the changed targets to the
  // journal. Private proposals may remain for inspection if a later check fails.
  const again=planMaintenance(root,options);
  if(again.expect!==plan.expect)throw Error('maintenance input changed while staging; canonical memory untouched');
  const tx=transactionPreview(root,{plan:manifest});
  if(tx.head!==plan.record.head||tx.files.length!==plan.changed.length||tx.files.some(x=>!plan.changed.some(y=>y.target===x.target&&y.before===x.before&&y.after===x.after)))throw Error('transaction preview differs from maintenance plan');
  const applied=transactionApply(root,{plan:manifest,expect:tx.expect,reviewed:true,
    validateEvidence:()=>verifyReviewed(root,plan.record.head,plan.facts)});
  return {...applied,maintenance_expect:plan.expect,proposal:manifest,
    note:'Reviewed maintenance transaction. Run health; semantic correctness is not inferred. Private proposals and rollback journal retained.'};
}
export function maintenanceCli(args,{stdout=process.stdout,stderr=process.stderr}={}){
  try{
    const [command,...rest]=args,positionals=[],options={command,lines:[]},seen=new Set();
    let json=false,dry=false;
    for(let i=0;i<rest.length;i++){
      const a=rest[i];
      if(!a.startsWith('--')){positionals.push(a);continue;}
      if(a!=='--line'&&seen.has(a))throw Error('duplicate option');
      seen.add(a);
      if(a==='--json'){json=true;continue;}
      if(a==='--reviewed'){options.reviewed=true;continue;}
      if(a==='--apply'){options.apply=true;continue;}
      if(a==='--dry-run'){dry=true;continue;}
      if(!['--topic','--line','--expect'].includes(a)||!rest[i+1]||rest[i+1].startsWith('--'))throw Error('unknown option or missing value');
      const value=rest[++i];
      if(a==='--line'){if(!/^\d+$/.test(value))throw Error('invalid line');options.lines.push(Number(value));}
      else options[a.slice(2)]=value;
    }
    if(positionals.length>1||dry&&options.apply)throw Error('invalid maintenance arguments');
    const result=maintain(path.resolve(positionals[0]??'.'),options);
    if(json)stdout.write(JSON.stringify(result,null,2)+'\n');
    else stdout.write(result.status+': '+(Array.isArray(result.files)?result.files.length:result.files??0)+' files\n'+(result.expect?'Plan: '+result.expect+'\n':'')+result.note+'\n');
    return 0;
  }catch(error){stderr.write('ERROR: '+error.message+'\n');return 2;}
}
