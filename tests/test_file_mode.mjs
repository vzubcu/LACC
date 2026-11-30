import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeWithMode } from '../skills/lean-context-memory/scripts/lacc-file-mode.mjs';

test('exclusive file write keeps bytes and exact POSIX mode despite umask',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lacc-mode-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'result.md'), bytes=Buffer.from('original\r\n');
  const old=process.umask(0o077);
  try{writeWithMode(file,bytes,0o644);}finally{process.umask(old);}
  assert.deepEqual(fs.readFileSync(file),bytes);
  if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o777,0o644);
  assert.throws(()=>writeWithMode(file,Buffer.from('overwrite'),0o644),/EEXIST/);
  assert.deepEqual(fs.readFileSync(file),bytes);
});
test('invalid mode is rejected before creating any file',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lacc-mode-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const mode of [-1,0o1000,1.5,null])assert.throws(()=>writeWithMode(path.join(dir,'bad'),Buffer.from('x'),mode),/invalid/);
  assert.deepEqual(fs.readdirSync(dir),[]);
});
