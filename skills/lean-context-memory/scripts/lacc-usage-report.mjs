// UR-4 M4 candidate. Compare reported usage; never infer tokens from bytes.
import path from 'node:path';
import { explicitInput,jsonlRecords } from './lacc-jsonl.mjs';
import { FORMATS,normalizeResponse,object,count,add } from './lacc-usage-providers.mjs';
const COUNTS=['input_tokens','cached_input_tokens','output_tokens','cache_write_input_tokens'];
const IDENTITY=['task_id','pair_id','model','fixture_commit','config_id','cache_mode'];
const SOURCES=['provider_usage','codex_token_count','codex_exec_turn'];
const zero=()=>Object.fromEntries(COUNTS.map(k=>[k,0]));
const equal=(a,b)=>COUNTS.every(k=>a[k]===b[k]);
const validText=v=>typeof v==='string'&&v.trim().length>0;
const duration=v=>{if(v!=null&&(typeof v!=='number'||!Number.isFinite(v)||v<0)) throw Error('duration must be a finite non-negative harness measurement');return v??null;};
export function usage(raw,peak=false) {
  object(raw,'usage');
  const v={...Object.fromEntries(COUNTS.slice(0,3).map(k=>[k,count(raw[k],k)])),cache_write_input_tokens:count(Object.hasOwn(raw,'cache_write_input_tokens')?raw.cache_write_input_tokens:0)};
  const total=add(v.input_tokens,v.output_tokens);
  if(v.cached_input_tokens>v.input_tokens||v.cache_write_input_tokens>v.input_tokens-v.cached_input_tokens) throw Error('cache counts exceed reported input');
  if(Object.hasOwn(raw,'total_tokens')&&count(raw.total_tokens)!==total) throw Error('inconsistent total_tokens');
  if(peak){v.peak_input_tokens=count(raw.peak_input_tokens);if(v.peak_input_tokens>v.input_tokens) throw Error('peak input cannot exceed cumulative input');}
  return v;
}
function accumulate(t,v){for(const k of COUNTS)t[k]=add(t[k],v[k]);}
async function* records(stream){for await(const row of jsonlRecords(stream))yield object(row);}
export async function captureUsage(mode,stream,{model,format}){
  const totals=zero();let peak=0,updates=0;
  if(mode==='capture-api'){
    const seen=new Map();
    for await(const row of records(stream)){
      const n=normalizeResponse(format,row);
      if(n.model!==model) throw Error('trace contains a different model or mixed model versions');
      const v=usage(n.usage);
      if(seen.has(n.id)){if(!equal(seen.get(n.id),v))throw Error('conflicting duplicate response');continue;}
      seen.set(n.id,v);accumulate(totals,v);peak=Math.max(peak,v.input_tokens);
    }
    if(!seen.size)throw Error('no final provider usage records');
    return {source:'provider_usage',counts:totals,peak,updates:seen.size,provider_format:format};
  }
  if(mode==='capture-codex'){
    let previous=null;const models=new Set();
    for await(const row of records(stream)){
      const p=object(row.payload??{},'trace payload');
      if(/spawn_agent|delegate/.test(String(p.name??'')))throw Error('delegated work requires aggregated child usage');
      if(row.type==='turn_context'&&p.model)models.add(p.model);
      if(row.type!=='event_msg'||p.type!=='token_count'||!p.info)continue;
      const total=usage(p.info.total_token_usage),last=usage(p.info.last_token_usage);
      const delta=Object.fromEntries(COUNTS.map(k=>[k,total[k]-(previous?.[k]??0)]));
      if(COUNTS.some(k=>delta[k]<0))throw Error('usage counter reset; use a complete fresh session');
      if(COUNTS.some(k=>delta[k]!==0)){if(!equal(delta,last))throw Error('incomplete trace or non-request usage update');updates++;}
      peak=Math.max(peak,last.input_tokens);previous=total;
    }
    if(!previous||!updates)throw Error('no usable reported token_count records');
    if(models.size&&(models.size!==1||!models.has(model)))throw Error('trace contains a different model or mixed model versions');
    return {source:'codex_token_count',counts:previous,peak,updates};
  }
  if(mode!=='capture-codex-exec')throw Error('unsupported capture command');
  let thread=null,started=0,completed=0;
  for await(const row of records(stream)){
    if(row.type==='thread.started'){
      if(thread!==null||!validText(row.thread_id))throw Error('invalid or duplicate thread.started');thread=row.thread_id;
    }else if(row.type==='turn.started'){
      if(thread===null||started!==completed)throw Error('nested turn or missing thread.started');started++;
    }else if(row.type==='turn.completed'){
      if(thread===null||started!==completed+1)throw Error('turn.completed without corresponding turn.started');
      const v=usage(row.usage);accumulate(totals,v);peak=Math.max(peak,v.input_tokens);completed++;
    }else if(['turn.failed','error'].includes(row.type))throw Error('failed/interrupted Codex exec trace');
    else if(['item.started','item.updated','item.completed'].includes(row.type)){
      const item=object(row.item,'Codex exec item');
      if(['collab_agent_tool_call','agent_spawn'].includes(item.type)||item.type==='mcp_tool_call'&&/spawn_agent|delegate/.test(String(item.tool??'')))throw Error('delegated work needs aggregated child usage');
    }
  }
  if(thread===null||!completed||started!==completed)throw Error('incomplete Codex exec session; missing turn completion');
  return {source:'codex_exec_turn',counts:totals,peak,updates:completed,usage_granularity:'turn',peak_semantics:'max_turn_input_not_context_occupancy',model_from_trace_verified:false};
}
export async function loadUsageRuns(stream){
  const runs=new Map();
  for await(const row of records(stream)){
    if([...IDENTITY,'trace_path'].some(k=>!validText(row[k])))throw Error('missing run identity or trace path');
    if(!['cold','warm'].includes(row.cache_mode)||!SOURCES.includes(row.source))throw Error('invalid cache regime or measurement source');
    if(row.quality_passed!=null&&typeof row.quality_passed!=='boolean')throw Error('quality_passed must be true, false or null');
    const k=JSON.stringify([row.task_id,row.pair_id]);
    if(runs.has(k))throw Error('duplicate task/pair');
    runs.set(k,{...row,duration_ms:duration(row.duration_ms),usage:usage(row.usage,true)});
  }
  if(!runs.size)throw Error('no run measurements');
  return runs;
}
function aggregate(rows,rates){
  const t=zero();let peak=0,ms=0,allMs=true;
  for(const row of rows){accumulate(t,row.usage);peak=Math.max(peak,row.usage.peak_input_tokens);if(row.duration_ms==null)allMs=false;else ms+=row.duration_ms;}
  if(!Number.isFinite(ms))throw Error('duration aggregate overflow');
  const {cache_write_input_tokens,...counts}=t;
  const data={...counts,uncached_input_tokens:t.input_tokens-t.cached_input_tokens,total_tokens:add(t.input_tokens,t.output_tokens),peak_input_tokens:peak,duration_ms:allMs?ms:null};
  if(rates){if(cache_write_input_tokens)throw Error('cache-write pricing is unsupported; omit rates');data.estimated_cost=(data.uncached_input_tokens*rates[0]+data.cached_input_tokens*rates[1]+data.output_tokens*rates[2])/1000000;if(!Number.isFinite(data.estimated_cost))throw Error('cost aggregate overflow');}
  return data;
}
const percent=(a,b)=>a===0?null:(a-b)*100/a;
const qc=rows=>{const q={passed:0,failed:0,unverified:0};for(const r of rows)q[r.quality_passed===true?'passed':r.quality_passed===false?'failed':'unverified']++;return q;};
export function compareUsage(before,after,rates=null){
  if(!before.size||before.size!==after.size||[...before.keys()].some(k=>!after.has(k)))throw Error('task/pair sets must match; do not omit failed or expensive runs');
  const l=[...before.values()],r=[...after.values()],both=[...l,...r];
  // Mixed cohorts are deliberately rejected rather than pricing incomparable models together.
  const cohort=['model','config_id','cache_mode','source','usage_granularity','provider_format'];
  for(const field of cohort)if(new Set(both.map(x=>x[field]??null)).size!==1)throw Error('mixed '+field+' values; separate experiments');
  if(rates&&(!Array.isArray(rates)||rates.length!==3||rates.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0)))throw Error('supply all three finite non-negative rates');
  const paired=[],reps=new Map();
  for(const [key,row] of before){
    const other=after.get(key);
    if(IDENTITY.some(k=>row[k]!==other[k]))throw Error('matched metadata differs');
    const v=percent(add(row.usage.input_tokens,row.usage.output_tokens),add(other.usage.input_tokens,other.usage.output_tokens));
    if(v!==null)paired.push(v);reps.set(row.task_id,(reps.get(row.task_id)??0)+1);
  }
  const left=aggregate(l,rates),right=aggregate(r,rates),q1=qc(l),q2=qc(r);
  const pass=q1.passed===l.length&&q2.passed===r.length;
  paired.sort((a,b)=>a-b);const middle=Math.floor(paired.length/2);
  const median=paired.length?paired.length%2?paired[middle]:(paired[middle-1]+paired[middle])/2:null;
  const pilot=[...reps.values()].some(n=>n<5);
  const note=(pilot?'Pilot: fewer than five matched repetitions per task.':'Matched observations; no causal or statistical-significance claim.')+' Peak input is an observed context proxy, not exact context occupancy; cached input is already included in input.'+(pass?'':' Quality failed or is unverified; savings claims are blocked.');
  return {comparable:pass,pairs:before.size,baseline:left,optimized:right,quality_counts:{baseline:q1,optimized:q2},savings_pct:pass?Object.fromEntries(Object.keys(left).map(k=>[k,left[k]!=null&&right[k]!=null?percent(left[k],right[k]):null])):null,median_paired_total_savings_pct:pass?median:null,paired_total_savings_range_pct:pass&&paired.length?[paired[0],paired.at(-1)]:null,note};
}
function options(args,allowed){
  const values=new Map(),pos=[];
  for(let i=0;i<args.length;i++){
    const a=args[i];
    if(!a.startsWith('-')){pos.push(a);continue;}
    if(!allowed.includes(a)||values.has(a))throw Error('unknown or duplicate option');
    if(a==='--json'){values.set(a,true);continue;}
    const v=args[++i];if(v===undefined||v.startsWith('--'))throw Error('missing option value');values.set(a,v);
  }
  return {values,pos};
}
const numeric=v=>{if(!validText(v)||!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v))throw Error('invalid numeric option');return duration(Number(v));};
export async function usageReport(args,{stdout=process.stdout,stderr=process.stderr}={}){
  try{
    const [command,...rest]=args;
    if(command==='compare'){
      const names=['--input-rate','--cached-input-rate','--output-rate'];
      const {values,pos}=options(rest,['--json',...names]);
      if(pos.length!==2)throw Error('compare requires two explicit JSONL files');
      const rates=names.some(k=>values.has(k))?names.map(k=>numeric(values.get(k))):null;
      const left=await loadUsageRuns(explicitInput(pos[0])),right=await loadUsageRuns(explicitInput(pos[1]));
      const result=compareUsage(left,right,rates);
      if(values.has('--json'))stdout.write(JSON.stringify(result,null,2)+'\n');
      else{stdout.write((result.comparable?'COMPARABLE':'QUALITY BLOCKED')+': '+result.pairs+' matched run pairs\n');for(const k of Object.keys(result.baseline))stdout.write(k+': '+result.baseline[k]+' -> '+result.optimized[k]+(result.savings_pct?.[k]!=null?'; savings '+result.savings_pct[k].toFixed(2)+'%':'')+'\n');stdout.write(result.note+'\n');}
      return result.comparable?0:1;
    }
    if(!['capture-api','capture-codex','capture-codex-exec'].includes(command))throw Error('usage-report requires compare or a capture command');
    const identityFlags=IDENTITY.map(k=>'--'+k.replaceAll('_','-'));
    const {values,pos}=options(rest,[...identityFlags,'--quality','--duration-ms',...(command==='capture-api'?['--format']:[])]);
    if(pos.length!==1)throw Error('capture requires one explicit trace file');
    const metadata=Object.fromEntries(IDENTITY.map((k,i)=>[k,values.get(identityFlags[i])]));
    if(IDENTITY.some(k=>!validText(metadata[k]))||!['cold','warm'].includes(metadata.cache_mode))throw Error('missing or invalid capture identity');
    const quality=values.get('--quality')??'unverified',format=values.get('--format');
    if(!['passed','failed','unverified'].includes(quality)||command==='capture-api'&&!FORMATS.includes(format))throw Error('invalid quality or provider format');
    const ms=values.has('--duration-ms')?numeric(values.get('--duration-ms')):null;
    const {counts,peak,updates,...details}=await captureUsage(command,explicitInput(pos[0]),{model:metadata.model,format});
    const result={...metadata,...details,trace_path:path.basename(pos[0]),quality_passed:quality==='unverified'?null:quality==='passed',duration_ms:ms,usage:{...counts,peak_input_tokens:peak},usage_updates:updates};
    stdout.write(JSON.stringify(result)+'\n');return 0;
  }catch(error){stderr.write('ERROR: '+(error.code?'input I/O failed ('+error.code+')':error.message)+'\n');return 2;}
}
