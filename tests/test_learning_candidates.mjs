import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {learningPropose,learningList,learningRead,learningReview} from '../skills/lean-context-memory/scripts/lacc-learning.mjs';
const parse=r=>JSON.parse(r.text);
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lacc learning '));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const git=(...args)=>{const r=spawnSync('git',['-C',dir,...args],{encoding:'utf8',windowsHide:true,timeout:30000});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
  git('init','-q');git('config','user.email','fixture@example.test');git('config','user.name','Fixture');git('config','commit.gpgsign','false');git('config','core.hooksPath',path.join(dir,'.disabled-hooks'));
  fs.writeFileSync(path.join(dir,'source.txt'),'source\n');git('add','source.txt');git('commit','-qm','fixture');
  fs.mkdirSync(path.join(dir,'.lacc-proposals'));
  fs.mkdirSync(path.join(dir,'memory/topics'),{recursive:true});const canonical=path.join(dir,'memory/topics/lessons.md');fs.writeFileSync(canonical,'# Lessons\n');
  const contentFile='.lacc-proposals/lesson.json',data={type:'lesson',claim:'Use explicit test fixture',sources:['source.txt'],test_outcome:'passed',limitations:'Synthetic only'};
  const write=value=>fs.writeFileSync(path.join(dir,contentFile),JSON.stringify(value));
  write(data);return {dir,canonical,data,write,opts:{task:'task',actor:'codex',expectedHead:git('rev-parse','HEAD'),contentFile}};
}
test('private candidates are idempotent, listed without prose and never mutate canonical facts',t=>{
  const {dir,opts,canonical}=fixture(t),before=fs.readFileSync(canonical);
  const a=parse(learningPropose(dir,opts)),b=parse(learningPropose(dir,opts));
  assert.equal(a.status,'created');assert.equal(b.status,'existing');assert.equal(a.id,b.id);
  assert.ok(!learningList(dir,{task:opts.task}).text.includes('Use explicit'));
  assert.equal(learningRead(dir,{task:opts.task,id:a.id}).code,1);
  assert.deepEqual(fs.readFileSync(canonical),before);
});
test('review is explicit, source-backed and advisory even when accepted',t=>{
  const {dir,opts,canonical}=fixture(t);const id=parse(learningPropose(dir,opts)).id;
  const review={task:opts.task,id,actor:'claude',decision:'accept-for-manual-promotion',expectedHead:opts.expectedHead};
  assert.throws(()=>learningReview(dir,review),/reviewed/);
  assert.equal(parse(learningReview(dir,{...review,reviewed:true})).canonical_mutated,false);
  const read=parse(learningRead(dir,{task:opts.task,id}));assert.equal(read.items.length,1);assert.equal(read.record.trust,'unverified-proposal');
  assert.equal(fs.readFileSync(canonical,'utf8'),'# Lessons\n');
});
test('dirty sources block acceptance; conflicting decisions remain visible',t=>{
  const {dir,opts}=fixture(t);const id=parse(learningPropose(dir,opts)).id;
  const review={task:opts.task,id,actor:'claude',reviewed:true,expectedHead:opts.expectedHead};
  fs.writeFileSync(path.join(dir,'source.txt'),'changed\n');
  assert.throws(()=>learningReview(dir,{...review,decision:'accept-for-manual-promotion'}),/sources/);
  learningReview(dir,{...review,decision:'reject'});learningReview(dir,{...review,actor:'gemini',decision:'needs-review'});
  assert.equal(parse(learningRead(dir,{task:opts.task,id})).review_conflict,true);
});
test('secret-looking input, unsafe paths and stale HEAD fail closed',t=>{
  const {dir,opts,data,write}=fixture(t);
  write({...data,claim:'password: secret-value'});assert.throws(()=>learningPropose(dir,opts),/secret/);
  write({...data,sources:['../outside']});assert.throws(()=>learningPropose(dir,opts));
  write(data);assert.throws(()=>learningPropose(dir,{...opts,expectedHead:'a'.repeat(40)}),/HEAD/);
});
