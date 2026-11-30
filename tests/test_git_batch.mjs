import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkPaths,parseBatchEntries,batchMetadata } from '../skills/lean-context-memory/scripts/lacc-git-batch.mjs';
const response = text => ({ok:true,stdout:Buffer.from(text)});
test('batch parser preserves duplicate stages, unicode, spaces, absent paths',()=>{
  const parsed=parseBatchEntries(response('100644 a 1\tsrc/a b.ts\0'+'100644 b 2\tsrc/a b.ts\0'+'100644 c 0\tsrc/ș.ts\0'),['src/a b.ts','src/ș.ts','missing']);
  assert.equal(parsed.get('src/a b.ts').length,2);
  assert.equal(parsed.get('src/ș.ts').length,1);
  assert.deepEqual(parsed.get('missing'),[]);
});
test('unexpected paths, incomplete records and invalid UTF-8 trigger fallback',()=>{
  assert.equal(parseBatchEntries(response('100644 a 0\tother\0'),['src/a']),null);
  assert.equal(parseBatchEntries(response('100644 a 0\tsrc/a'),['src/a']),null);
  assert.equal(parseBatchEntries({ok:true,stdout:Buffer.from([255,0])},['src/a']),null);
});
test('path batches obey count and byte budgets',()=>{
  const chunks=chunkPaths(Array.from({length:200},(_,i)=>'src/'+i+'x'.repeat(200)));
  assert.equal(chunks.flat().length,200);
  for(const chunk of chunks) {
    assert.ok(chunk.length<=64);
    assert.ok(chunk.reduce((n,p)=>n+Buffer.byteLength(p)+4,0)<=8192);
  }
});
test('ambiguous metadata or non-root checkout does not produce batch entries',()=>{
  const byRev=new Map([['abc',new Set(['a','b'])]]);
  assert.equal(batchMetadata('.',byRev,()=>response('nested/\n')).size,0);
  assert.equal(batchMetadata('.',byRev,(_r,args)=>args[0]==='rev-parse'?response('\n'):response('100644 a 0\tother\0')).size,0);
});
