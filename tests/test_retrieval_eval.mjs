import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {readEvaluationRows,compareRetrieval} from '../benchmarks/retrieval-eval.mjs';
const meta={query_id:'q1',fixture_commit:'a'.repeat(40),snapshot_sha:'b'.repeat(64)};
const stream=x=>Readable.from(x.map(r=>JSON.stringify(r)+'\n'));
const labels=()=>readEvaluationRows(stream([{...meta,judgments:[{fact_id:'a',label:'relevant'},{fact_id:'b',label:'relevant'},{fact_id:'c',label:'irrelevant'},{fact_id:'d',label:'review-required'}]}]),'labels');
const predictions=(results,status='complete',more={})=>readEvaluationRows(stream([{...meta,results,status,...more}]),'predictions');
test('matched retrieval metrics include precision, recall, and reciprocal rank',async()=>{
  const result=compareRetrieval(await labels(),await predictions(['c','a']),await predictions(['a','b']),2);
  assert.equal(result.comparable,true);assert.equal(result.baseline.recall_at_k,0.5);assert.equal(result.baseline.mrr_at_k,0.5);
  assert.equal(result.optimized.precision_at_k,1);assert.equal(result.delta.recall_at_k,0.5);
});
test('review-required exposure, unjudged facts and incomplete scans block comparisons',async()=>{
  for(const [results,status,field] of [[['d'],'complete','review_required_exposure'],[['unknown'],'complete','unjudged_results'],[['a'],'incomplete','incomplete_queries']]){
    const r=compareRetrieval(await labels(),await predictions(['a']),await predictions(results,status),2);
    assert.equal(r.comparable,false);assert.equal(r.delta,null);assert.equal(r.optimized[field],1);
  }
});
test('missing queries, mismatched snapshots and duplicate prediction IDs fail closed',async()=>{
  const a=await labels(),p=await predictions(['a']);
  assert.throws(()=>compareRetrieval(a,p,new Map()),/query sets/);
  const other=await predictions(['a'],'complete',{snapshot_sha:'c'.repeat(64)});
  assert.throws(()=>compareRetrieval(a,p,other),/snapshot/);
  await assert.rejects(predictions(['a','a']),/invalid prediction/);
});
test('no relevant labels are reported separately, not as perfect recall',async()=>{
  const a=await readEvaluationRows(stream([{...meta,judgments:[{fact_id:'c',label:'irrelevant'}]}]),'labels');
  const r=compareRetrieval(a,await predictions([]),await predictions(['c']),5);
  assert.equal(r.baseline.recall_at_k,null);assert.equal(r.optimized.queries_without_relevant,1);assert.equal(r.optimized.precision_at_k,0);
});
