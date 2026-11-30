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
  const expected=fs.readdirSync(path.join(root,'tests')).filter(x=>/^test_.*\.py$/.test(x)).sort();
  assert.deepEqual(ledger.families.map(x=>path.basename(x.path)).sort(),expected);
  for(const row of ledger.families){
    assert.equal(row.acceptance,'UNVERIFIED');
    const methods=[...fs.readFileSync(path.join(root,row.path),'utf8').matchAll(/^\s*def (test_\w+)\(/gm)].map(x=>x[1]);
    assert.deepEqual(row.methods,methods,row.path);
    assert.ok(methods.length>0);
    assert.equal(new Set(methods).size,methods.length);
    for(const suite of row.candidate_suites){
      assert.match(suite,/^test_[a-z0-9_-]+\.mjs$/);
      assert.ok(fs.statSync(path.join(root,'tests',suite)).isFile(),suite);
    }
  }
});
