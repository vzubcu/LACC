import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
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

test('CLI checks exact checkout SHA, file boundaries and clean status',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lacc-matrix-cli-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root=path.join(dir,'repo');fs.mkdirSync(path.join(root,'tests'),{recursive:true});
  const cli=path.join(root,'tests/aggregate_node_only.mjs');
  fs.copyFileSync(fileURLToPath(new URL('./aggregate_node_only.mjs',import.meta.url)),cli);
  for(const name of expected)fs.writeFileSync(path.join(root,'tests',name),'// fixture\n');
  const git=(...args)=>{const g=spawnSync('git',['-C',root,...args],{encoding:'utf8',timeout:15000,windowsHide:true});assert.equal(g.status,0,g.stderr);return g.stdout.trim();};
  git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.test');git('config','commit.gpgsign','false');git('config','core.hooksPath',path.join(root,'.disabled-hooks'));git('add','.');git('commit','-qm','fixture');
  const sha=git('rev-parse','HEAD');
  const files=reports().map(r=>{const file=path.join(dir,r.platform+'.json');fs.writeFileSync(file,JSON.stringify({...r,head:sha}));return file;});
  const run=(args=files)=>spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:15000,windowsHide:true});
  const accepted=run();assert.equal(accepted.status,0,accepted.stderr+accepted.stdout);
  assert.equal(JSON.parse(accepted.stdout).release_gate,'NOT_PASSED');
  const wrong=path.join(dir,'wrong.json');fs.writeFileSync(wrong,JSON.stringify(report('win32')));
  assert.equal(run([wrong,...files.slice(1)]).status,1);
  const malformed=path.join(dir,'bad.json');fs.writeFileSync(malformed,'{'.repeat(40));
  assert.equal(run([malformed]).status,2);
  const large=path.join(dir,'large.json');fs.writeFileSync(large,'x'.repeat(1024*1024+1));
  assert.equal(run([large]).status,2);
  const link=path.join(dir,'linked.json');
  try{fs.symlinkSync(files[0],link,'file');assert.equal(run([link]).status,2);}
  catch(e){if(!['EPERM','EACCES','ENOTSUP'].includes(e.code))throw e;t.diagnostic('file symlink unavailable');}
  fs.writeFileSync(path.join(root,'dirty.txt'),'untracked');
  assert.equal(run().status,2);
});
