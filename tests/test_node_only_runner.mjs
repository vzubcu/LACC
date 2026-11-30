import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url));
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'lacc-node-only-runner-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'tests'));
  for(const file of ['run_consolidated.mjs','consolidated_reporter.mjs'])fs.copyFileSync(path.join(here,file),path.join(root,'tests',file));
  fs.writeFileSync(path.join(root,'tests','test_core.mjs'),"import test from 'node:test';test('fixture',()=>{});\n");
  fs.writeFileSync(path.join(root,'tests','test_node_python_parity.mjs'),"throw Error('legacy test intentionally fails if invoked');\n");
  const git=(...args)=>{const r=spawnSync('git',['-C',root,...args],{encoding:'utf8',timeout:15000,windowsHide:true});assert.equal(r.status,0,r.stderr);};
  git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.test');git('config','commit.gpgsign','false');git('config','core.hooksPath',path.join(root,'.disabled-hooks'));git('add','.');git('commit','-qm','runner fixture');
  return root;
}
function run(t,root,args=[]){
  const env={...process.env,LACC_PYTHON:path.join(root,'missing-python')};
  delete env.NODE_TEST_CONTEXT;
  const r=spawnSync(process.execPath,['tests/run_consolidated.mjs',...args],{cwd:root,encoding:'utf8',timeout:60000,windowsHide:true,env});
  const dir=r.stdout.match(/^Local report: (.+)\r?$/m)?.[1]?.trim();
  assert.ok(dir,r.stderr+r.stdout);t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return {r,report:JSON.parse(fs.readFileSync(path.join(dir,'report.json'),'utf8'))};
}
test('default and Bash-free aliases execute core only without claiming legacy acceptance',t=>{
  const root=fixture(t);
  for(const args of [[],['--node-only'],['--bash-free']]){
    const {r,report}=run(t,root,args);
    assert.equal(r.status,0,r.stderr+r.stdout);assert.equal(report.validation_mode,'node-only');
    assert.equal(report.legacy_check,'NOT_RUN');assert.equal(report.python,null);
    assert.deepEqual(report.suite_results.map(x=>x.suite),['test_core.mjs']);
    assert.equal(report.node_core_status,'PASS');assert.equal(report.local_suite_status,'PASS');
    assert.equal(report.release_eligible,false);
  }
});
test('explicit legacy mode preserves a failure and does not mark parity passed',t=>{
  const root=fixture(t),{r,report}=run(t,root,['--legacy']);
  assert.equal(r.status,1,r.stderr+r.stdout);
  assert.equal(report.validation_mode,'legacy-differential');assert.equal(report.node_core_status,'PASS');
  assert.equal(report.legacy_check,'INCOMPLETE_OR_FAIL');
  assert.equal(report.suite_results.find(x=>x.suite==='test_node_python_parity.mjs').status,'FAIL');
  assert.equal(report.suite_results.find(x=>x.suite==='python-unittest').status,'UNVERIFIED');
});
