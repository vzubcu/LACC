import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseBoundedJson } from '../skills/lean-tool-execution/scripts/lte-json.mjs';
const skill=fileURLToPath(new URL('../skills/lean-tool-execution/',import.meta.url));
const cli=path.join(skill,'scripts/lte.mjs');
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lte fixture '));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
function run(dir,...args){return spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8',timeout:10000,windowsHide:true,env:{...process.env,CLAUDE_CODE:'1',CODEX_SESSION_ID:'SECRET_CANARY'}});}
function json(dir,...args){const r=run(dir,...args);assert.equal(r.status,0,r.stderr);assert.ok(Buffer.byteLength(r.stdout)<=8192);return JSON.parse(r.stdout);}
const declared={schema:'lte.host.v1',host:'claude-code',features:{nativeTools:'configured',toolSearch:'advertised',programmaticCalling:'unknown',isolatedCode:'unsupported'}};
test('default capability report is offline, conservative and independent of ambient host variables',t=>{
  const dir=fixture(t),cap=json(dir,'capabilities','--json');
  assert.equal(cap.schema,'lte.capabilities.v1');assert.equal(cap.host.host,'unknown');assert.equal(cap.host.evidence,'not-observed');
  assert.ok(Object.values(cap.policy).every(x=>x===false));assert.equal(cap.acceptance.host,'UNVERIFIED');assert.equal(cap.acceptance.tokenSavings,'NOT_MEASURED');
  assert.doesNotMatch(JSON.stringify(cap),/SECRET_CANARY/);assert.deepEqual(fs.readdirSync(dir),[]);
});
test('explicit host manifest is unverified data, never authorization',t=>{
  const dir=fixture(t);fs.writeFileSync(path.join(dir,'host.json'),JSON.stringify(declared));
  const cap=json(dir,'capabilities','--host-manifest','host.json');
  assert.equal(cap.host.evidence,'operator-declared-unverified');assert.equal(cap.host.features.toolSearch,'advertised');assert.equal(cap.policy.externalCalls,false);
  const result=json(dir,'route','--tool-count','20','--result-bytes','20000','--host-manifest','host.json');
  assert.equal(result.route,'evaluate-native-optimization');assert.equal(result.authorizationGranted,false);assert.equal(result.executionAvailable,false);
});
test('small workloads use direct native guidance; no optimization or savings claimed',t=>{
  const dir=fixture(t);assert.equal(json(dir,'route','--tool-count','3','--result-bytes','8192').route,'direct-native-if-authorized');
  assert.equal(json(dir,'route','--tool-count','4','--result-bytes','8192').route,'manual-bounded-native');
});
test('unsupported commands, duplicate options, missing values and bad bounds fail closed',t=>{
  const dir=fixture(t);for(const args of [['run'],['capabilities','--json','--json'],['capabilities','--host-manifest'],['route','--tool-count','0','--result-bytes','2'],['route','--tool-count','2'],['route','--tool-count','10001','--result-bytes','0'],['capabilities','--secret-canary']]){
    const r=run(dir,...args);assert.equal(r.status,2,args.join(' '));assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/secret-canary/);
  }
});
test('unknown schema, invented tested status, null, extra fields and unsafe keys are refused',t=>{
  const dir=fixture(t);const file=path.join(dir,'host.json');
  for(const raw of [JSON.stringify({...declared,schema:'lte.host.v2'}),JSON.stringify({...declared,features:{...declared.features,toolSearch:'tested'}}),JSON.stringify({...declared,credential:'SECRET_CANARY'}),'null','{"__proto__":{}}','{"constructor":{}}']){
    fs.writeFileSync(file,raw);const r=run(dir,'capabilities','--host-manifest','host.json');assert.equal(r.status,2,r.stderr);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/SECRET_CANARY/);
  }
});
test('bounded parser rejects malformed bytes, deep trees, unsafe integers and excessive input',()=>{
  for(const bytes of [Buffer.from([255]),Buffer.from('['.repeat(30)+'0'+']'.repeat(30)),Buffer.from('9007199254740992'),Buffer.alloc(32769,32),Buffer.from('{"a":1e999}')])assert.throws(()=>parseBoundedJson(bytes));
});
test('project path boundary and symlink rejection do not disclose contents',t=>{
  const dir=fixture(t),outside=fixture(t);const secret=path.join(outside,'host.json');fs.writeFileSync(secret,'SECRET_CANARY');
  const r=run(dir,'capabilities','--host-manifest',secret);assert.equal(r.status,2);assert.doesNotMatch(r.stderr+r.stdout,/SECRET_CANARY/);
  try {fs.symlinkSync(outside,path.join(dir,'linked'),process.platform==='win32'?'junction':'dir');}
  catch(e){if(!['EPERM','EACCES','ENOTSUP'].includes(e.code))throw e;t.diagnostic('symlink creation unavailable; native acceptance required');return;}
  const linked=run(dir,'capabilities','--host-manifest','linked/host.json');assert.equal(linked.status,2);assert.doesNotMatch(linked.stderr+linked.stdout,/SECRET_CANARY/);
});
test('copied skill CLI works without memory skill, repo root or dependencies',t=>{
  const dir=fixture(t),installed=path.join(dir,'standalone skill');fs.cpSync(skill,installed,{recursive:true});
  const r=spawnSync(process.execPath,[path.join(installed,'scripts/lte.mjs'),'capabilities'],{cwd:dir,encoding:'utf8',timeout:10000,windowsHide:true});assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).stage,'LTE-11-candidate');
});
