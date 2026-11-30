// UR-4 M4 candidate: compare complete matched reported totals, never estimates.
import { explicitInput,jsonlRecords } from './lacc-jsonl.mjs';
const MATCH=['task_id','pair_id','model','fixture_commit','config_id','cache_mode'];
const SOURCES=new Set(['jetbrains_session_explorer','host_session_total']);
const NOTE='Total tokens only; input/output/cache breakdown and cost cannot be inferred. Compare fresh, matched, independently verified agent sessions. Results from fewer than five pairs per task are a pilot.';
export async function readRuns(stream) {
  const runs=new Map(),sessions=new Set();
  for await(const row of jsonlRecords(stream)) {
    if(!row||typeof row!=='object'||Array.isArray(row)) throw Error('record must be a JSON object');
    for(const key of [...MATCH,'session_id']) if(typeof row[key]!=='string'||!row[key].trim()) throw Error('missing or invalid '+key);
    if(!['cold','warm'].includes(row.cache_mode)) throw Error('cache_mode must be cold or warm');
    if(!SOURCES.has(row.source)) throw Error('source must name a reporting system, not an estimate');
    if(!Number.isSafeInteger(row.total_tokens)||row.total_tokens<=0) throw Error('total_tokens must be a positive reported safe integer');
    if(row.quality_passed!=null&&typeof row.quality_passed!=='boolean') throw Error('quality_passed must be true, false or null');
    const key=JSON.stringify([row.task_id,row.pair_id]);
    if(runs.has(key)) throw Error('duplicate task/pair');
    if(sessions.has(row.session_id)) throw Error('duplicate session_id within an arm');
    sessions.add(row.session_id);runs.set(key,row);
  }
  if(!runs.size) throw Error('no reported measurements');
  return runs;
}
const round=n=>Number(n.toFixed(4));
function sum(rows) {
  let total=0;
  for(const row of rows) {
    total+=row.total_tokens;
    if(!Number.isSafeInteger(total)) throw Error('aggregate exceeds safe integer range');
  }
  return total;
}
function quality(rows) {
  const result={passed:0,failed:0,unverified:0};
  for(const row of rows) result[row.quality_passed===true?'passed':row.quality_passed===false?'failed':'unverified']++;
  return result;
}
export function compareRuns(left,right) {
  if(!left.size||!right.size) throw Error('no reported measurements');
  const baseline=[...left.values()],optimized=[...right.values()],both=[...baseline,...optimized];
  const ids=new Set(baseline.map(r=>r.session_id));
  if(optimized.some(r=>ids.has(r.session_id))) throw Error('session_id is reused across baseline and optimized');
  for(const field of ['model','config_id','cache_mode','source'])
    if(new Set(both.map(r=>r[field])).size!==1) throw Error('mixed '+field+' values across benchmark; separate these experiments');
  if(left.size!==right.size||[...left.keys()].some(key=>!right.has(key))) throw Error('task/pair sets differ; do not omit failed or expensive attempts');
  const paired=[],counts=new Map();
  for(const [key,row] of left) {
    const other=right.get(key);
    if(MATCH.some(field=>row[field]!==other[field])) throw Error('unmatched metadata for task/pair');
    paired.push((row.total_tokens-other.total_tokens)*100/row.total_tokens);
    counts.set(row.task_id,(counts.get(row.task_id)??0)+1);
  }
  const before=sum(baseline),after=sum(optimized),q1=quality(baseline),q2=quality(optimized);
  const passAll=q1.passed===left.size&&q2.passed===right.size;
  paired.sort((a,b)=>a-b);
  const middle=Math.floor(paired.length/2);
  const median=paired.length%2?paired[middle]:(paired[middle-1]+paired[middle])/2;
  return {comparable:passAll,pairs:left.size,source:baseline[0].source,baseline_total_tokens:before,optimized_total_tokens:after,
    savings_pct:passAll?round((before-after)*100/before):null,
    median_paired_savings_pct:passAll?round(median):null,
    paired_range_pct:passAll?[round(paired[0]),round(paired.at(-1))]:null,
    quality_counts:{baseline:q1,optimized:q2},
    pilot:[...counts.values()].some(n=>n<5),note:NOTE};
}
export async function sessionTotals(args,{stdout=process.stdout,stderr=process.stderr}={}) {
  try {
    const positional=[],flags=new Set();
    for(const arg of args) {
      if(arg==='--json'&&!flags.has(arg)) flags.add(arg);
      else if(arg.startsWith('-')) throw Error('unknown or duplicate option; supply two explicit files');
      else positional.push(arg);
    }
    if(positional.length!==2) throw Error('usage: session-totals BASELINE.jsonl OPTIMIZED.jsonl [--json]');
    const left=await readRuns(explicitInput(positional[0]));
    const right=await readRuns(explicitInput(positional[1]));
    const r=compareRuns(left,right);
    if(flags.has('--json')) stdout.write(JSON.stringify(r,null,2)+'\n');
    else stdout.write((r.comparable?'COMPARABLE':'QUALITY BLOCKED')+': '+r.pairs+' pairs\nReported total tokens: '+r.baseline_total_tokens+' -> '+r.optimized_total_tokens+'\nSavings %: '+(r.savings_pct===null?'None':r.savings_pct)+'\n'+r.note+'\n');
    return r.comparable?0:1;
  } catch(error) {
    stderr.write('ERROR: '+(error.code?'input I/O failed ('+error.code+')':error.message)+'\n');
    return 2;
  }
}
