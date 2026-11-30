import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {coordinate} from '../skills/lean-context-memory/scripts/lacc-coordination.mjs';
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lacc-coord-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 git('init','-q');git('-c','user.name=Fixture','-c','user.email=fixture@example.test','commit','--allow-empty','-qm','initial');
 return {root,git,head:git('rev-parse','HEAD')};
}
const read=r=>JSON.parse(r.text);
test('claim, conflict, idempotency, digest-bound release',t=>{
 const {root,head}=fixture(t),a={task:'work',actor:'a',expectedHead:head};
 assert.equal(read(coordinate(root,'coordination-status',a)).status,'unclaimed');
 const first=read(coordinate(root,'coordination-claim',a));assert.equal(first.status,'claimed');
 assert.equal(read(coordinate(root,'coordination-claim',a)).record.digest,first.record.digest);
 assert.equal(coordinate(root,'coordination-claim',{...a,actor:'b'}).code,1);
 assert.equal(coordinate(root,'coordination-release',{...a,expect:'0'.repeat(64)}).code,1);
 assert.equal(read(coordinate(root,'coordination-release',{...a,expect:first.record.digest})).status,'released');
 assert.equal(read(coordinate(root,'coordination-claim',{...a,actor:'b'})).status,'claimed');
});
test('stale HEAD and crash lock remain visible; never steal',t=>{
 const {root,head,git}=fixture(t),a={task:'work',actor:'a',expectedHead:head};
 coordinate(root,'coordination-claim',a);
 git('-c','user.name=Fixture','-c','user.email=fixture@example.test','commit','--allow-empty','-qm','next');
 assert.equal(read(coordinate(root,'coordination-status',a)).status,'stale-head');
 fs.mkdirSync(path.join(root,'memory/coordination/work.lock'));
 assert.equal(read(coordinate(root,'coordination-status',a)).status,'busy');
 assert.equal(read(coordinate(root,'coordination-claim',{...a,expectedHead:git('rev-parse','HEAD')})).status,'busy');
 assert.throws(()=>coordinate(root,'coordination-status',{task:'../outside'}));
});
