import test from 'node:test';
import assert from 'node:assert/strict';
import {createSdkBridge} from '../skills/lean-tool-execution/scripts/lte-sdk-bridge.mjs';
const list={method:'tools/list',params:{}};
const call={method:'tools/call',params:{name:'read',arguments:{id:1}}};
function setup(overrides={}){
 const seen=[];const sdk={request(...args){seen.push(args);return Promise.resolve(args[0].method==='tools/list'?{tools:[]}:{structuredContent:{rows:[{id:1}]}});}};
 const bridge=createSdkBridge({sdk,family:'v2',authorize:()=>true,readOnlyTools:['read'],...overrides});return {bridge,seen};
}
test('v1 and v2 use distinct documented request signatures and exact result schema objects',async()=>{
 const v2=setup();await v2.bridge.request(list);await v2.bridge.request(call);assert.equal(v2.seen[0].length,2);assert.ok(v2.seen[0][1].signal instanceof AbortSignal);
 const schemas={list:{tag:'list-schema'},call:{tag:'call-schema'}},v1=setup({family:'v1',schemas});await v1.bridge.request(list);await v1.bridge.request(call);assert.equal(v1.seen[0].length,3);assert.equal(v1.seen[0][1],schemas.list);assert.equal(v1.seen[1][1],schemas.call);assert.equal(v1.seen[1][2].resetTimeoutOnProgress,false);
 assert.throws(()=>setup({family:'v1'}));assert.throws(()=>setup({family:'v2',schemas}));
});
test('requires trusted callback and approved tool; never dispatches unsupported methods or extra arguments',async()=>{
 assert.throws(()=>setup({authorize:undefined}));for(const req of [{method:'resources/read',params:{}},{method:'tools/call',params:{name:'write',arguments:{}}},{method:'tools/call',params:{name:'read',arguments:{},_meta:{}}},{method:'tools/list',params:{cursor:'x'.repeat(1025)}}]){const f=setup();await assert.rejects(f.bridge.request(req));assert.equal(f.seen.length,0);assert.equal(f.bridge.stats().sealed,true);}
 const f=setup({authorize:()=>false});await assert.rejects(f.bridge.request(call));assert.equal(f.seen.length,0);
});
test('authorization cannot mutate dispatched literal arguments; asynchronous approval is denied',async()=>{
 const f=setup({authorize:q=>{q.params.arguments.id=99;return true;}});await f.bridge.request(call);assert.equal(f.seen[0][0].params.arguments.id,1);
 for(const authorize of [async()=>true,async()=>{throw Error('SECRET_CANARY');}]){const g=setup({authorize});await assert.rejects(g.bridge.request(call));assert.equal(g.seen.length,0);}
});
test('list pages and calls share one request budget; exhausted sessions never dispatch again',async()=>{
 const f=setup({maxRequests:2});await f.bridge.request(list);await f.bridge.request({method:'tools/list',params:{cursor:'next'}});await assert.rejects(f.bridge.request(call));assert.equal(f.seen.length,2);assert.equal(f.bridge.stats().requests,2);assert.equal(f.bridge.stats().sealed,true);
});
test('combined request and response bytes are bounded; failures seal the session',async()=>{
 const f=setup({maxBytes:100,maxResponseBytes:100});await f.bridge.request(list);await assert.rejects(f.bridge.request(call));assert.ok(f.bridge.stats().bytes<=100);assert.equal(f.bridge.stats().sealed,true);
 const g=setup({maxResponseBytes:20});await assert.rejects(g.bridge.request(call));assert.equal(g.bridge.stats().sealed,true);
});
test('interactive, task, tool-error and text-only results fail closed without disclosure',async()=>{
 for(const result of [{resultType:'input_required',inputRequests:[{secret:'CANARY'}]},{task:{id:'x'}},{isError:true,content:[{text:'CANARY'}]},{content:[{text:'CANARY'}]},{structuredContent:{},requestState:'CANARY'}]){const f=setup({sdk:{request:async()=>result}});await assert.rejects(f.bridge.request(call),e=>!e.message.includes('CANARY'));assert.equal(f.bridge.stats().sealed,true);}
});
test('SDK errors are sanitized and not retried',async()=>{
 let n=0;const f=setup({sdk:{request:async()=>{n++;throw Error('SECRET_CANARY');}}});await assert.rejects(f.bridge.request(call),e=>!e.message.includes('SECRET_CANARY'));await assert.rejects(f.bridge.request(call));assert.equal(n,1);
});
test('timeout aborts client, late completion cannot reopen sealed bridge',async()=>{
 let aborted=false,n=0;const f=setup({sdk:{request(q,o){n++;return new Promise(resolve=>{o.signal.addEventListener('abort',()=>{aborted=true;resolve({structuredContent:{}});},{once:true});});}}});await assert.rejects(f.bridge.request(call,{timeout:25}));assert.equal(aborted,true);assert.equal(f.bridge.stats().sealed,true);await assert.rejects(f.bridge.request(call));assert.equal(n,1);
});
test('parent cancellation and concurrent dispatch are refused without a second call',async()=>{
 const c=new AbortController();let n=0;const f=setup({sdk:{request(q,o){n++;return new Promise(resolve=>o.signal.addEventListener('abort',()=>resolve({structuredContent:{}}),{once:true}));}}});const first=f.bridge.request(call,{signal:c.signal});await Promise.resolve();await assert.rejects(f.bridge.request(call));c.abort();await assert.rejects(first);assert.equal(n,1);
 const g=setup();const done=new AbortController();done.abort();await assert.rejects(g.bridge.request(call,{signal:done.signal}));assert.equal(g.seen.length,0);
});
