import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { readRuns,compareRuns,sessionTotals } from '../skills/lean-context-memory/scripts/lacc-session-totals.mjs';
const row=(session,total,more={})=>({task_id:'task',pair_id:'pair',model:'pinned',fixture_commit:'abc',config_id:'cfg',cache_mode:'cold',source:'host_session_total',session_id:session,total_tokens:total,quality_passed:true,...more});
const read=rows=>readRuns(Readable.from(rows.map(x=>JSON.stringify(x)+'\n')));
test('matched totals retain increased costs and compute paired median',async()=>{
  const left=await read([row('a',100),row('b',200,{pair_id:'2'})]);
  const right=await read([row('c',80),row('d',220,{pair_id:'2'})]);
  const r=compareRuns(left,right);
  assert.equal(r.comparable,true);assert.equal(r.savings_pct,0);assert.equal(r.median_paired_savings_pct,5);
  assert.deepEqual(r.paired_range_pct,[-10,20]);assert.equal(r.pilot,true);
});
test('quality failures and missing evidence block all savings claims',async()=>{
  for(const q of [false,null,undefined]){
    const r=compareRuns(await read([row('a',100)]),await read([row('b',50,{quality_passed:q})]));
    assert.equal(r.comparable,false);assert.equal(r.savings_pct,null);assert.equal(r.paired_range_pct,null);
    assert.equal(r.quality_counts.optimized[q===false?'failed':'unverified'],1);
  }
});
test('reject estimates, duplicate attempts and unsafe totals',async()=>{
  for(const rows of [[row('a',0)],[row('a',100,{source:'estimate'})],[row('a',100),row('b',100)],[row('a',100),row('a',100,{pair_id:'2'})],[row('a',9007199254740992)]]){
    await assert.rejects(read(rows));
  }
});
test('reject mismatched cohort, reused session and omitted attempts',async()=>{
  const left=await read([row('a',100)]);
  for(const rows of [[row('b',50,{cache_mode:'warm'})],[row('a',50)],[row('b',50,{fixture_commit:'other'})],[row('b',50,{pair_id:'other'})],[row('b',50),row('c',60,{pair_id:'2'})]]){
    const right=await read(rows);
    assert.throws(()=>compareRuns(left,right));
  }
});
test('aggregate unsafe integers fail instead of rounding totals',async()=>{
  const max=Number.MAX_SAFE_INTEGER;
  const left=await read([row('a',max),row('b',1,{pair_id:'2'})]);
  const right=await read([row('c',1),row('d',1,{pair_id:'2'})]);
  assert.throws(()=>compareRuns(left,right),/safe integer/);
});
test('explicit file CLI returns 0 for comparable and 1 for quality blocked',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lacc totals '));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const a=path.join(dir,'a.jsonl'),b=path.join(dir,'b.jsonl');fs.writeFileSync(a,JSON.stringify(row('a',100))+'\n');
  for(const [q,expected] of [[true,0],[false,1]]){
    fs.writeFileSync(b,JSON.stringify(row('b',80,{quality_passed:q}))+'\n');
    let out='',err='';const code=await sessionTotals([a,b,'--json'],{stdout:{write:s=>out+=s},stderr:{write:s=>err+=s}});
    assert.equal(code,expected,err);assert.equal(JSON.parse(out).savings_pct,q?20:null);
  }
});

test('cross-pair session reuse and mixed model cohorts cannot claim savings',async()=>{
  const left=await read([row('a',100),row('b',200,{pair_id:'2'})]);
  const reused=await read([row('c',80),row('a',120,{pair_id:'2'})]);
  assert.throws(()=>compareRuns(left,reused),/reused/);
  const mixed=await read([row('c',80),row('d',120,{pair_id:'2',model:'different'})]);
  assert.throws(()=>compareRuns(left,mixed),/mixed model/);
});
