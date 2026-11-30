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

test('index is queried once across revisions but history remains revision-bound',()=>{
  const byRev=new Map([['old',new Set(['a','b'])],['new',new Set(['a','b'])]]);
  const calls=[];
  const data=batchMetadata('.',byRev,(_r,args)=>{
    calls.push(args);
    if(args[0]==='rev-parse') return response('\n');
    const rev=args[0]==='ls-tree'?args[4]:'index';
    return response(['a','b'].map(p=>'100644 '+rev+' 0\t'+p+'\0').join(''));
  });
  assert.equal(calls.filter(x=>x[0]==='ls-files').length,1);
  assert.equal(calls.filter(x=>x[0]==='ls-tree').length,2);
  assert.equal(data.size,4);
  assert.deepEqual(data.get('old\0a').indexEntries,data.get('new\0a').indexEntries);
  assert.notDeepEqual(data.get('old\0a').histEntries,data.get('new\0a').histEntries);
});
test('aliases across revisions cannot share batched index entries',()=>{
  const byRev=new Map([['old',new Set(['A','b'])],['new',new Set(['a','c'])]]);
  const calls=[];
  const data=batchMetadata('.',byRev,(_r,args)=>{
    calls.push(args);
    if(args[0]==='rev-parse') return response('\n');
    return response('');
  });
  assert.ok(calls.filter(x=>x[0]==='ls-files').every(x=>!x.includes('A')&&!x.includes('a')));
  assert.equal(data.has('old\0A'),false);
  assert.equal(data.has('new\0a'),false);
});
