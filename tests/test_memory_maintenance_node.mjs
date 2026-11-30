import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {maintain} from '../skills/lean-context-memory/scripts/lacc-maintenance.mjs';
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lacc maintenance '));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  function git(...args){const r=spawnSync('git',['-C',dir,...args],{encoding:'utf8',windowsHide:true,timeout:30000});assert.equal(r.status,0,r.stderr);return r.stdout.trim();}
  git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.test');git('config','commit.gpgsign','false');git('config','core.hooksPath',path.join(dir,'.disabled-hooks'));
  fs.writeFileSync(path.join(dir,'source.txt'),'source\n');git('add','source.txt');git('commit','-qm','fixture');
  fs.mkdirSync(path.join(dir,'memory/topics'),{recursive:true});
  const file=path.join(dir,'memory/topics/facts.md'),tick=String.fromCharCode(96),head=git('rev-parse','HEAD');
  const fact='- Fact | source: '+tick+'source.txt'+tick+' | verified: '+tick+head+tick;
  fs.writeFileSync(file,'# Facts\r\n'+fact+'\r\n'+fact+'\r\n'+fact+' | state: review\r\n'+tick.repeat(3)+'\r\n'+fact+'\r\n'+tick.repeat(3)+'\r\n');
  return {dir,file,fact,head};
}
test('compact preview is read-only and preserves distinct review state and fenced content',t=>{
  const {dir,file}=fixture(t),before=fs.readFileSync(file);
  const result=maintain(dir,{command:'compact'});
  assert.equal(result.status,'preview');assert.equal(result.files.length,1);assert.deepEqual(result.files[0].lines,[3]);
  assert.deepEqual(fs.readFileSync(file),before);assert.equal(fs.existsSync(path.join(dir,'.lacc-proposals')),false);
});
test('reviewed compact applies via journal and preserves CRLF bytes',t=>{
  const {dir,file,fact}=fixture(t),preview=maintain(dir,{command:'compact'});
  const result=maintain(dir,{command:'compact',apply:true,reviewed:true,expect:preview.expect});
  assert.equal(result.status,'applied');assert.equal(result.files,1);
  const text=fs.readFileSync(file,'utf8');assert.ok(text.includes(fact+' | state: review\r\n'));
  assert.equal(text.split('\r\n').filter(l=>l===fact).length,2);
  assert.ok(fs.existsSync(path.join(dir,result.journal)));
});
test('changed digest and unreviewed apply leave canonical bytes intact',t=>{
  const {dir,file}=fixture(t),preview=maintain(dir,{command:'compact'});
  assert.throws(()=>maintain(dir,{command:'compact',apply:true,expect:preview.expect}),/reviewed/);
  fs.appendFileSync(file,'# changed\r\n');const before=fs.readFileSync(file);
  assert.throws(()=>maintain(dir,{command:'compact',apply:true,reviewed:true,expect:preview.expect}),/expect/);
  assert.deepEqual(fs.readFileSync(file),before);
});
test('revalidation requires explicit review and refuses dirty source',t=>{
  const {dir,file}=fixture(t);
  const opts={command:'revalidate',topic:'facts.md',lines:[4]};
  assert.throws(()=>maintain(dir,opts),/reviewed/);
  const preview=maintain(dir,{...opts,reviewed:true});assert.equal(preview.files.length,1);
  fs.writeFileSync(path.join(dir,'source.txt'),'dirty\n');const before=fs.readFileSync(file);
  assert.throws(()=>maintain(dir,{...opts,reviewed:true,apply:true,expect:preview.expect}),/source/);
  assert.deepEqual(fs.readFileSync(file),before);
});
test('reviewed revalidation rejects fenced lines and uses the actual current revision',t=>{
  const {dir,file,head}=fixture(t);
  assert.throws(()=>maintain(dir,{command:'revalidate',topic:'facts.md',lines:[6],reviewed:true}),/durable fact/);
  const opts={command:'revalidate',topic:'facts.md',lines:[4],reviewed:true};
  const preview=maintain(dir,opts);const result=maintain(dir,{...opts,apply:true,expect:preview.expect});
  assert.equal(result.status,'applied');assert.ok(fs.readFileSync(file,'utf8').includes(head));assert.ok(!fs.readFileSync(file,'utf8').includes('| state: review'));
});

test('compaction preserves cross-topic discoverability and exact POSIX permissions under restrictive umask',t=>{
  const {dir,file,fact}=fixture(t);
  const second=path.join(dir,'memory/topics/security.md');
  fs.writeFileSync(second,'# Security\n'+fact+'\n');
  const originalSecond=fs.readFileSync(second);
  if(process.platform!=='win32')fs.chmodSync(file,0o644);
  const preview=maintain(dir,{command:'compact'});
  assert.deepEqual(preview.files.map(x=>x.target),['memory/topics/facts.md']);
  const previous=process.umask(0o077);
  let applied;
  try {applied=maintain(dir,{command:'compact',apply:true,reviewed:true,expect:preview.expect});}
  finally {process.umask(previous);}
  assert.equal(applied.status,'applied');
  assert.deepEqual(fs.readFileSync(second),originalSecond);
  assert.ok(fs.readFileSync(file,'utf8').includes(fact+'\r\n'));
  if(process.platform!=='win32') {
    assert.equal(fs.statSync(file).mode&0o777,0o644);
    const backup=path.join(dir,'memory/archive/lacc-transactions',applied.transaction,'before/memory/topics/facts.md');
    assert.equal(fs.statSync(backup).mode&0o777,0o644);
  }
});
test('assume-unchanged cannot bypass reviewed revalidation',t=>{
  const {dir,file}=fixture(t);
  const r=spawnSync('git',['-C',dir,'update-index','--assume-unchanged','source.txt'],{encoding:'utf8',timeout:15000,windowsHide:true});
  assert.equal(r.status,0,r.stderr);
  fs.writeFileSync(path.join(dir,'source.txt'),'changed while hidden\n');
  const before=fs.readFileSync(file);
  assert.throws(()=>maintain(dir,{command:'revalidate',topic:'facts.md',lines:[4],reviewed:true}),/source/);
  assert.deepEqual(fs.readFileSync(file),before);
});
