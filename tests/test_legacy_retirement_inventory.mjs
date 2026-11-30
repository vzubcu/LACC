import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const ledger=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/legacy-test-inventory.json'),'utf8'));
test('every historical Python test method has a review-pending inventory entry',()=>{
  assert.equal(ledger.schema,1);
  assert.equal(ledger.status,'REVIEW_PENDING');
  assert.match(ledger.history_commit,/^[a-f0-9]{40}$/);
  assert.equal(ledger.families.length,12);
  assert.equal(new Set(ledger.families.map(row=>row.path)).size,12);
  assert.equal(ledger.families.reduce((n,row)=>n+row.methods.length,0),135);
  for(const row of ledger.families){
    assert.equal(row.acceptance,'UNVERIFIED');
    assert.match(row.path,/^tests\/test_[a-z0-9_-]+\.py$/);
    assert.equal(fs.existsSync(path.join(root,row.path)),false);
    const methods=row.methods;
    assert.ok(methods.every(name=>/^test_[a-z0-9_]+$/.test(name)));
    assert.ok(methods.length>0);
    assert.equal(new Set(methods).size,methods.length);
    for(const suite of row.candidate_suites){
      assert.match(suite,/^test_[a-z0-9_-]+\.mjs$/);
      assert.ok(fs.statSync(path.join(root,'tests',suite)).isFile(),suite);
    }
  }
});
