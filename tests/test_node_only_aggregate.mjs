import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateNative } from './aggregate_node_only.mjs';
const head='a'.repeat(40), expected=['test_core.mjs','test_security.mjs'];
const report = platform => ({schema:1, scope:'one-local-native-host', platform, head,
  validation_mode:'node-only', legacy_check:'NOT_RUN', python:null, node:'v22.20.0', git:'git version 2.47.3',
  repo_status_before:'clean',repo_status_after:'clean',node_core_status:'PASS',local_suite_status:'PASS',
  installer_check:'PASS',release_eligible:false,suite_results:[...expected.map(suite=>({suite,status:'PASS',exit_code:0,error:null,signal:null,complete:true,tests:3,passed:3,failed:0,skipped:0,cancelled:0,todo:0})),
    {suite:'installer-smoke',status:'PASS',exit_code:0,error:null,signal:null}]});
const reports=()=>['win32','linux','darwin'].map(report);
test('three matching complete native reports are reported evidence, not release or legacy certification',()=>{
  const r=aggregateNative(reports(),expected,head);
  assert.equal(r.automated_evidence,'REPORTED_PASS_PENDING_INDEPENDENT_REVIEW');
  assert.equal(r.legacy_acceptance,'NOT_EVALUATED');assert.equal(r.release_gate,'NOT_PASSED');
  assert.equal(r.host_delivery,'not-observed');assert.equal(r.issues.length,0);
});
test('missing and duplicate platforms and wrong candidate SHA fail',()=>{
  for(const rows of [[],reports().slice(1),[...reports(),report('linux')],reports().map(r=>({...r,head:'b'.repeat(40)}))]) {
    assert.equal(aggregateNative(rows,expected,head).automated_evidence,'INCOMPLETE_OR_FAIL');
  }
});
test('reject wrong scope, old Node, dirty checkout, invented local or installer verdict',()=>{
  for(const patch of [{validation_mode:'legacy-differential'},{python:'Python 3.11'},{legacy_check:'PASS'},
    {node:'v22.16.0'},{git:null},{repo_status_after:'dirty'},{local_suite_status:'INCOMPLETE_OR_FAIL'},
    {installer_check:'NOT_RUN'},{release_eligible:true}]){
    const rows=reports();Object.assign(rows[0],patch);
    assert.equal(aggregateNative(rows,expected,head).platforms.win32,'INCOMPLETE_OR_FAIL');
  }
});
test('reject forged counts, skips, cancellations, duplicates and missing installer row',()=>{
  for(const mutate of [r=>r.suite_results[0].tests=0,r=>r.suite_results[0].todo=1,
    r=>r.suite_results[0].cancelled=1,r=>r.suite_results[0].skipped=1,r=>r.suite_results[0].complete=false,
    r=>r.suite_results[0].signal='SIGTERM',r=>r.suite_results[0].error='timeout',
    r=>r.suite_results.push(r.suite_results[0]),r=>r.suite_results.pop(),r=>r.suite_results.at(-1).exit_code=3]){
    const rows=reports();mutate(rows[1]);
    assert.equal(aggregateNative(rows,expected,head).platforms.linux,'INCOMPLETE_OR_FAIL');
  }
});
