import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contextPressure } from '../skills/lean-context-memory/scripts/lacc-context-pressure.mjs';
import { jsonlRecords } from '../skills/lean-context-memory/scripts/lacc-jsonl.mjs';
const event=(last,window)=>({type:'event_msg',payload:{type:'token_count',info:{last_token_usage:last,model_context_window:window,total_token_usage:{total_tokens:999999}}}});
async function run(args,rows=[]) {
  let out='',err='';
  const code=await contextPressure(args,{stdin:Readable.from(rows.map(x=>JSON.stringify(x)+'\n')),stdout:{write:s=>out+=s},stderr:{write:s=>err+=s}});
  return {code,out,err,result:out.startsWith('{')?JSON.parse(out):null};
}
test('threshold boundaries preserve legacy statuses; no auto compact',async()=>{
  for(const [used,status] of [[699,'normal'],[700,'checkpoint'],[800,'compact_recommended'],[900,'urgent']]) {
    const r=await run(['--used-context-tokens',String(used),'--context-window','1000','--json']);
    assert.equal(r.code,0,r.err);assert.equal(r.result.status,status);assert.equal(r.result.auto_compact,false);
  }
});
test('latest active-context trace wins over request input and cumulative total',async()=>{
  const r=await run(['--codex-trace','-','--json'],[event({total_tokens:700,input_tokens:900},1000),event({total_tokens:810,input_tokens:100},1000)]);
  assert.equal(r.code,0,r.err);assert.equal(r.result.used_tokens,810);assert.equal(r.result.metric,'active_context_tokens');assert.equal(r.result.status,'compact_recommended');
});
test('request input is a proxy, and custom thresholds work',async()=>{
  const r=await run(['--input-tokens','650','--context-window','1000','--checkpoint-at','50','--compact-at','60','--urgent-at','70','--json']);
  assert.equal(r.code,0,r.err);assert.equal(r.result.metric,'request_input_proxy');assert.equal(r.result.status,'compact_recommended');
});
test('missing, mismatched and malformed usage fails closed',async()=>{
  for(const [args,rows] of [
    [['--codex-trace','-','--json'],[]],
    [['--codex-trace','-','--context-window','1200'],[event({total_tokens:700},1000)]],
    [['--codex-trace','-'],[event({total_tokens:true},1000)]],
    [['--input-tokens','10','--context-window','0'],[]],
    [['--input-tokens','10','--context-window','1000','--checkpoint-at','80','--compact-at','70'],[]],
    [['--input-tokens','9007199254740992','--context-window','1000'],[]],
    [['--input-tokens','10','--used-context-tokens','10'],[]]
  ]) {const r=await run(args,rows);assert.equal(r.code,2,r.err);assert.equal(r.out,'');}
});
test('JSONL handles chunk boundaries, rejects invalid UTF8 and bounded overflow',async()=>{
  const raw=Buffer.from('{"word":"ș"}\n{}\n');
  const read=async chunks=>{const rows=[];for await(const row of jsonlRecords(Readable.from(chunks),{bytes:100,lineBytes:20,records:2}))rows.push(row);return rows;};
  assert.deepEqual(await read([raw.subarray(0,10),raw.subarray(10)]),[{word:'ș'},{}]);
  await assert.rejects(read([Buffer.from([0xff,10])]),/UTF-8/);
  await assert.rejects(read([Buffer.alloc(21,65)]),/line byte/);
  await assert.rejects(read([Buffer.from('{}\n{}\n{}\n')]),/record limit/);
});

test('file and stdin request-input proxy use latest event, not cumulative usage',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lacc-pressure-port-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const rows=[event({input_tokens:650},1000),event({input_tokens:910},1000)];
  const file=path.join(dir,'session.jsonl');
  fs.writeFileSync(file,rows.map(x=>JSON.stringify(x)+'\n').join(''));
  const fromFile=await run(['--codex-trace',file,'--json']);
  const fromStdin=await run(['--codex-trace','-','--json'],rows);
  for(const result of [fromFile,fromStdin]){
    assert.equal(result.code,0,result.err);
    assert.equal(result.result.metric,'request_input_proxy');
    assert.equal(result.result.used_tokens,910);
    assert.equal(result.result.status,'urgent');
    assert.equal(result.result.auto_compact,false);
  }
});
