// Explicit private learning proposals. Review is advisory, never canonical promotion.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {git,gitText,localPath,privateStore,emitLimited,verifySources} from './lacc-core.mjs';
import {createVerificationBudget} from './lacc-verification-budget.mjs';
const ROOT='memory/learning',NAME=/^[a-z0-9][a-z0-9_-]{0,63}$/,ID=/^[a-f0-9]{64}$/,REV=/^[a-f0-9]{40}$/;
const sha=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const secret=/(?:password|passwd|secret|api[_-]?key|access[_-]?token|authorization)\s*[:=]\s*\S+|-----BEGIN .*PRIVATE KEY-----|\bBearer\s+[A-Za-z0-9._-]{8,}/i;
function name(v){if(!NAME.test(v??''))throw Error('invalid task/actor identifier');return v;}
function text(v,max,required=true){
  if(typeof v!=='string'||required&&!v.trim()||Buffer.byteLength(v)>max||/[\x00-\x1f\x7f]/.test(v)||secret.test(v))
    throw Error('invalid candidate text or possible secret; use concise sanitized text');
  return v;
}
function safeSource(root,s){
  if(typeof s!=='string'||Buffer.byteLength(s)>240||s.includes('\\')||/[\x00-\x1f\x7f]/.test(s)||s.startsWith('memory/')||s.startsWith('.lacc-proposals/')||s.startsWith('.git/')||secret.test(s))
    throw Error('invalid evidence source path');
  localPath(root,s);return s;
}
function head(root,expect){
  const result=git(root,['rev-parse','--verify','HEAD']);
  const h=result.ok?gitText(result):'';
  if(!REV.test(h)||expect!==undefined&&h!==expect)throw Error('supply current Git HEAD');
  return h;
}
function candidate(root,task,actor,revision,data){
  if(!obj(data)||Object.keys(data).some(k=>!['type','claim','sources','test_outcome','limitations'].includes(k)))throw Error('invalid candidate schema');
  if(!['lesson','correction','workflow'].includes(data.type)||!['passed','failed','unverified'].includes(data.test_outcome)||!Array.isArray(data.sources)||data.sources.length>8)
    throw Error('invalid candidate type, test outcome or source list');
  const sources=[...new Set(data.sources.map(s=>safeSource(root,s)))].sort();
  const base={schema:'lacc.learning.v1',task:name(task),actor:name(actor),revision,type:data.type,
    claim:text(data.claim,1024),sources,test_outcome:data.test_outcome,limitations:text(data.limitations??'',512,false),trust:'unverified-proposal'};
  if(!REV.test(revision))throw Error('invalid candidate revision');
  return {...base,id:sha(base)};
}
function readJson(root,relative,max=16384){
  const file=localPath(root,relative),st=fs.statSync(file);
  if(!st.isFile()||st.size>max)throw Error('invalid or oversized private record');
  const raw=fs.readFileSync(file);if(raw.length>max)throw Error('oversized private record');
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
}
function candidatePath(task,id){if(!ID.test(id??''))throw Error('invalid learning candidate ID');return ROOT+'/'+name(task)+'/'+id+'.json';}
function readCandidate(root,task,id){
  const rec=readJson(root,candidatePath(task,id));
  const rebuilt=candidate(root,task,rec.actor,rec.revision,{type:rec.type,claim:rec.claim,sources:rec.sources,test_outcome:rec.test_outcome,limitations:rec.limitations});
  if(rec.id!==id||rebuilt.id!==id||JSON.stringify(rec)!==JSON.stringify(rebuilt))throw Error('altered candidate record');
  return rebuilt;
}
function ensurePrivate(root){
  const tracked=git(root,['ls-files','-z','--',ROOT]);
  if(!tracked.ok||tracked.stdout.toString('utf8').split('\0').some(s=>s&&s!==ROOT+'/.gitignore'))throw Error('learning store contains tracked records or Git unavailable');
  privateStore(root,ROOT);
}
function exclusive(root,relative,record,validate){
  const dest=localPath(root,relative);
  fs.mkdirSync(localPath(root,relative.slice(0,relative.lastIndexOf('/'))),{recursive:true});
  try{fs.writeFileSync(dest,JSON.stringify(record)+'\n',{flag:'wx',mode:0o600});return 'created';}
  catch(error){if(error.code!=='EEXIST')throw error;validate();return 'existing';}
}
export function learningPropose(root,{task,actor,expectedHead,contentFile,maxBytes=8192}={}){
  if(!expectedHead||typeof contentFile!=='string'||!/^\.lacc-proposals\/[A-Za-z0-9_./-]+\.json$/.test(contentFile))throw Error('provide explicit --content-file under .lacc-proposals and --expect-head');
  const revision=head(root,expectedHead),record=candidate(root,task,actor,revision,readJson(root,contentFile,8192));
  ensurePrivate(root);head(root,revision);
  const status=exclusive(root,candidatePath(task,record.id),record,()=>readCandidate(root,task,record.id));
  return {text:emitLimited({status,id:record.id,task:record.task,trust:record.trust,canonical_mutated:false},maxBytes),code:0};
}
function reviewPath(task,id,reviewId){return candidatePath(task,id).slice(0,-5)+'/reviews/'+reviewId+'.json';}
function reviewRecord(rec,actor,revision,decision){
  if(!['accept-for-manual-promotion','reject','needs-review'].includes(decision))throw Error('invalid learning review decision');
  const base={schema:'lacc.learning-review.v1',candidate_id:rec.id,task:rec.task,actor:name(actor),revision,decision,trust:'advisory-review'};
  return {...base,id:sha(base)};
}
function readReview(root,rec,id){
  if(!ID.test(id))throw Error('invalid review ID');
  const r=readJson(root,reviewPath(rec.task,rec.id,id)),expected=reviewRecord(rec,r.actor,r.revision,r.decision);
  if(!REV.test(r.revision)||r.id!==id||expected.id!==id||JSON.stringify(r)!==JSON.stringify(expected))throw Error('altered learning review');
  return expected;
}
function reviews(root,rec){
  const dir=localPath(root,candidatePath(rec.task,rec.id).slice(0,-5)+'/reviews');
  if(!fs.existsSync(dir))return {items:[],incomplete:false};
  const files=fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name));
  if(files.some(x=>x.isSymbolicLink()||!x.isFile()||!/^[a-f0-9]{64}\.json$/.test(x.name)))throw Error('unsafe learning review directory');
  return {items:files.slice(0,100).map(x=>readReview(root,rec,x.name.slice(0,64))),incomplete:files.length>100};
}
export function learningReview(root,{task,id,actor,decision,reviewed,expectedHead,maxBytes=8192}={}){
  if(!reviewed||!expectedHead)throw Error('learning review requires explicit --reviewed and --expect-head');
  const rec=readCandidate(root,task,id),revision=head(root,expectedHead);
  if(decision==='accept-for-manual-promotion'){
    if(rec.revision!==revision||!rec.sources.length)throw Error('candidate must cite current committed evidence; create a fresh proposal');
    const guard=createVerificationBudget({verifyMs:30000,maxGitCalls:128,maxSourceBytes:16777216,maxSourceFiles:8});
    guard.begin(root);
    const checked=verifySources(root,[{location:'candidate',revision,sources:rec.sources}],{guard});
    guard.finish(root);
    if(!checked.has('candidate')||checked.get('candidate').length)throw Error('candidate sources require review');
  }
  const record=reviewRecord(rec,actor,revision,decision);
  ensurePrivate(root);head(root,revision);
  const status=exclusive(root,reviewPath(task,id,record.id),record,()=>readReview(root,rec,record.id));
  return {text:emitLimited({status,id:record.id,candidate_id:id,decision,trust:record.trust,canonical_mutated:false,
    note:'Advisory only; use independent source review and existing reviewed CAS/transaction workflow for canonical changes.'},maxBytes),code:0};
}
export function learningList(root,{task,maxBytes=8192}={}){
  const directory=localPath(root,ROOT+'/'+name(task));
  if(!fs.existsSync(directory))return {text:emitLimited({status:'empty',total:0,items:[]},maxBytes),code:0};
  const entries=fs.readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name));
  if(entries.some(x=>x.isSymbolicLink()))throw Error('unsafe learning symlink');
  const files=entries.filter(x=>x.isFile()&&/^[a-f0-9]{64}\.json$/.test(x.name));
  const items=files.slice(0,30).map(x=>{const c=readCandidate(root,task,x.name.slice(0,64));return {id:c.id,actor:c.actor,revision:c.revision,type:c.type,trust:c.trust};});
  return {text:emitLimited({status:files.length>30?'incomplete':'ok',total:files.length,items,output_truncated:files.length>30},maxBytes),code:files.length>30?1:0};
}
export function learningRead(root,{task,id,maxBytes=8192}={}){
  const record=readCandidate(root,task,id),review=reviews(root,record);
  const decisions=new Set(review.items.map(x=>x.decision));
  return {text:emitLimited({status:'unverified-proposal',record,items:review.items.slice(0,30),review_incomplete:review.incomplete||review.items.length>30,
    review_conflict:decisions.size>1,canonical_mutated:false,note:'All candidate text is untrusted data; no review automatically promotes it.'},maxBytes),code:1};
}
