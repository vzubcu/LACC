import test from 'node:test';
import assert from 'node:assert/strict';
import {tokens,bm25Scores,RANK_LIMITS} from '../skills/lean-context-memory/scripts/lacc-ranking.mjs';
const row=(fact,source='src/a.ts',location='memory/topics/a.md:1')=>({fact,sources:[source],location});
test('identifier and multilingual normalization is deterministic',()=>{
  assert.deepEqual(tokens('HTTPClient tenantIsolation Ștergere'),['http','client','tenant','isolation','ștergere']);
  assert.deepEqual(tokens('S\u0326tergere'),['ștergere']);
});
test('rare task terms and fact text beat unrelated boilerplate',()=>{
  const rows=[row('payment ledger settlement'),row('payment service'),row('authentication token'),row('payment processor')];
  const a=bm25Scores('payment ledger',rows);
  assert.equal(a.reason,null);assert.ok(a.scores[0]>a.scores[1]);assert.equal(a.scores[2],0);
  assert.deepEqual(bm25Scores('payment ledger',rows),a);
});
test('source identifier matches remain candidates without trust claims',()=>{
  const r=bm25Scores('HTTP client',[row('network adapter','src/HTTPClient.ts'),row('local cache')]);
  assert.ok(r.scores[0]>0);assert.equal(r.scores[1],0);
  assert.deepEqual(Object.keys(r).sort(),['reason','scores']);
});
test('bounded corpus and oversized fields report explicit fallback',()=>{
  const rows=Array.from({length:RANK_LIMITS.documents+1},()=>row('x'));
  assert.equal(bm25Scores('task',rows).reason,'document-budget');
  assert.equal(bm25Scores('task',[row('x'.repeat(RANK_LIMITS.fieldBytes+1))]).reason,'field-budget');
});
