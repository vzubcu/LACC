// LACC-07a: offline evaluation of independently labeled retrieval outputs.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { explicitInput,jsonlRecords } from '../skills/lean-context-memory/scripts/lacc-jsonl.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_./:-]{1,160}$/.test(v);
const sha=v=>typeof v==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const mean=v=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
const round=v=>v===null?null:Math.round(v*1000000)/1000000;
export async function readEvaluationRows(stream,kind){
  if(!['labels','predictions'].includes(kind))throw Error('invalid evaluation input kind');
  const rows=new Map();
  for await(const row of jsonlRecords(stream)){
    if(!object(row)||!id(row.query_id)||!sha(row.fixture_commit)||!sha(row.snapshot_sha)||rows.has(row.query_id))throw Error('invalid or duplicate query identity');
    if(kind==='labels'){
      if(!Array.isArray(row.judgments)||row.judgments.length>5000)throw Error('invalid judgment set');
      const judgments=new Map();
      for(const j of row.judgments){
        if(!object(j)||!id(j.fact_id)||judgments.has(j.fact_id)||!['relevant','irrelevant','review-required'].includes(j.label))throw Error('invalid or duplicate fact judgment');
        judgments.set(j.fact_id,j.label);
      }
      rows.set(row.query_id,{fixture_commit:row.fixture_commit,snapshot_sha:row.snapshot_sha,judgments});
    }else{
      if(!['complete','incomplete'].includes(row.status)||!Array.isArray(row.results)||row.results.length>20||row.results.some(x=>!id(x))||new Set(row.results).size!==row.results.length)throw Error('invalid prediction result set');
      rows.set(row.query_id,{fixture_commit:row.fixture_commit,snapshot_sha:row.snapshot_sha,status:row.status,results:[...row.results]});
    }
  }
  if(!rows.size)throw Error('empty evaluation dataset');
  return rows;
}
export function evaluateRetrieval(labels,predictions,k=5){
  if(!Number.isSafeInteger(k)||k<1||k>20)throw Error('k must be 1..20');
  if(!labels.size||labels.size!==predictions.size||[...labels.keys()].some(x=>!predictions.has(x)))throw Error('query sets differ; retain incomplete attempts');
  let incomplete=0,unjudged=0,stale=0,returned=0,staleQueries=0,withoutRelevant=0;
  const recalls=[],precisions=[],rr=[];
  for(const [key,truth] of labels){
    const got=predictions.get(key);
    if(got.fixture_commit!==truth.fixture_commit||got.snapshot_sha!==truth.snapshot_sha)throw Error('fixture or snapshot mismatch');
    if(got.status!=='complete')incomplete++;
    const results=got.results.slice(0,k);
    const relevant=[...truth.judgments.values()].filter(x=>x==='relevant').length;
    let hits=0,first=0,queryStale=0;
    for(const [i,found] of results.entries()){
      returned++;
      const label=truth.judgments.get(found);
      if(label===undefined)unjudged++;
      if(label==='review-required'){stale++;queryStale++;}
      if(label==='relevant'){hits++;if(!first)first=i+1;}
    }
    if(queryStale)staleQueries++;
    if(relevant)recalls.push(hits/relevant);else withoutRelevant++;
    precisions.push(hits/k);rr.push(first?1/first:0);
  }
  return {queries:labels.size,k,recall_at_k:round(mean(recalls)),precision_at_k:round(mean(precisions)),mrr_at_k:round(mean(rr)),
    queries_without_relevant:withoutRelevant,returned,review_required_exposure:stale,
    review_required_exposure_rate:returned?round(stale/returned):null,queries_with_review_exposure:staleQueries,
    incomplete_queries:incomplete,unjudged_results:unjudged,comparable:incomplete===0&&unjudged===0&&stale===0};
}
export function compareRetrieval(labels,baseline,optimized,k=5){
  const left=evaluateRetrieval(labels,baseline,k),right=evaluateRetrieval(labels,optimized,k);
  const comparable=left.comparable&&right.comparable;
  const delta=key=>left[key]===null||right[key]===null?null:round(right[key]-left[key]);
  return {schema:'lacc.retrieval-eval.v1',comparable,baseline:left,optimized:right,
    delta:comparable?{recall_at_k:delta('recall_at_k'),precision_at_k:delta('precision_at_k'),mrr_at_k:delta('mrr_at_k')}:null,
    note:'Metrics describe supplied labels and outputs only. Independently review label coverage and fixture provenance; no agent quality or token savings inferred. Precision uses k slots, recall excludes queries without relevant facts.'};
}
export async function runRetrievalEval(args,{stdout=process.stdout,stderr=process.stderr}={}){
  try{
    let k=5,seen=false;const files=[];
    for(let i=0;i<args.length;i++){
      if(args[i]==='--k'&&!seen){seen=true;const v=args[++i];if(!/^\d+$/.test(v??''))throw Error('invalid k');k=Number(v);}
      else if(args[i].startsWith('-'))throw Error('unknown option');
      else files.push(args[i]);
    }
    if(files.length!==3)throw Error('usage: node benchmarks/retrieval-eval.mjs LABELS BASELINE OPTIMIZED [--k N]');
    const labels=await readEvaluationRows(explicitInput(files[0]),'labels');
    const baseline=await readEvaluationRows(explicitInput(files[1]),'predictions');
    const optimized=await readEvaluationRows(explicitInput(files[2]),'predictions');
    const result=compareRetrieval(labels,baseline,optimized,k);
    stdout.write(JSON.stringify(result,null,2)+'\n');return result.comparable?0:1;
  }catch(error){stderr.write('ERROR: '+(error.code?'input I/O failed ('+error.code+')':error.message)+'\n');return 2;}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)
  process.exitCode=await runRetrievalEval(process.argv.slice(2));
