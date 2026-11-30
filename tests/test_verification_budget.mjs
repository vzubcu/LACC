import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createVerificationBudget, VerificationStopped } from '../skills/lean-context-memory/scripts/lacc-verification-budget.mjs';

const fixture = t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'lacc guard '));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const file = path.join(dir,'source.txt');
  fs.writeFileSync(file,'abc');
  return {dir,file};
};
const stopped = reason => e => e instanceof VerificationStopped && e.reason === reason;
test('deadline uses injected monotonic clock and remaining Git timeout', () => {
  let now = 0;
  const guard = createVerificationBudget({verifyMs:10}, {clock:()=>now,run:(_root,_args,opts)=>{
    assert.equal(opts.timeout,6); now=10; return {ok:true};
  }});
  now=4;
  assert.throws(()=>guard.runGit('.',[]),stopped('time-budget'));
  assert.equal(guard.report().used.git_calls,1);
});
test('bounded read never allocates an oversized source', t => {
  const {file}=fixture(t);
  const guard=createVerificationBudget({maxSourceBytes:2});
  assert.throws(()=>guard.readSource(file),stopped('source-byte-budget'));
  assert.equal(guard.report().used.source_bytes,0);
});
test('source change after read invalidates observed snapshot', t => {
  const {dir,file}=fixture(t);
  const guard=createVerificationBudget({maxSourceFiles:1});
  assert.equal(guard.readSource(file).toString(),'abc');
  fs.writeFileSync(file,'longer');
  assert.throws(()=>guard.finish(dir),stopped('evidence-changed-during-check'));
});
test('source read budget counts actual reads', t => {
  const {file}=fixture(t);
  const guard=createVerificationBudget({maxSourceFiles:1});
  guard.readSource(file);
  assert.throws(()=>guard.readSource(file),stopped('source-file-budget'));
});
