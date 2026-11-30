import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCatalog} from '../skills/lean-tool-execution/scripts/lte-catalog.mjs';
import {compilePlan,runFixture} from '../skills/lean-tool-execution/scripts/lte-engine.mjs';
import {runConnectedReadOnly} from '../skills/lean-tool-execution/scripts/lte-connected.mjs';
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const integer={type:'integer'},str={type:'string'},ref=(step,...path)=>({step,path});
function setup(){
 const identity={id:'demo',revision:'a'.repeat(64)},catalog=validateCatalog({schema:'lte.catalog.v1',connectors:[{...identity,tools:[
 {name:'seed',description:'Synthetic seed',inputSchema:obj({}),outputSchema:obj({id:integer,enabled:{type:'boolean'}}),annotations:{readOnlyHint:true}},
 {name:'read',description:'Synthetic read',inputSchema:obj({id:{type:'integer',minimum:1,maximum:3}}),outputSchema:obj({id:integer,state:str}),annotations:{readOnlyHint:true}}]}]});
 const rev=catalog.revision,tool=name=>catalog.tools.find(t=>t.id==='demo:'+name),step=(id,name,args)=>({id,op:'call',tool:'demo:'+name,schemaDigest:tool(name).schemaDigest,args});
 const policy={schema:'lte.policy.v1',catalogRevision:rev,allowedTools:['demo:seed','demo:read'],limits:{maxSteps:32,maxCalls:64,maxRows:10000,maxValueBytes:1048576,maxTotalBytes:8388608,maxOutputBytes:8192,maxMs:120000},output:{fields:['id','state'],masked:[],maxRows:5,stringAllowlist:{state:['open']}}};
 const plan={schema:'lte.plan.v1',catalogRevision:rev,steps:[{id:'batch',op:'callBatch',tool:'demo:read',schemaDigest:tool('read').schemaDigest,argsList:[{id:1},{id:2}]}],output:ref('batch')};
 const fixture={schema:'lte.fixture.v1',catalogRevision:rev,responses:[{tool:'demo:seed',args:{},result:{id:2,enabled:true}},{tool:'demo:read',args:{id:1},result:{id:1,state:'open'}},{tool:'demo:read',args:{id:2},result:{id:2,state:'open'}}]};
 return {identity,catalog,policy,plan,fixture,tool,step};
}
function execute(f){const c=compilePlan(f.plan,f.catalog,f.policy);return runFixture(c,f.fixture,c.planDigest);}
test('integrated fixture batch, call budget and string policy',()=>{const f=setup(),r=execute(f);assert.equal(r.status,'complete');assert.equal(r.fixtureCalls,2);assert.deepEqual(r.output.value,[{id:1,state:'open'},{id:2,state:'open'}]);f.fixture.responses[2].result.state='PRIVATE_CANARY';const blocked=execute(f);assert.equal(blocked.status,'blocked');assert.equal(blocked.output,null);assert.doesNotMatch(JSON.stringify(blocked),/PRIVATE_CANARY/);f.policy.limits.maxCalls=1;assert.throws(()=>execute(f),/planned call budget/);});
test('dynamic argument checked and unselected branch with absent response is not invoked',()=>{
 const f=setup();const tool=f.tool('read');
 // The chosen branch is counted by joining a local batch with a dynamic
 // lookup via a conditional scalar selecting the lookup ID. Final output is a batch.
 const seed=f.step('seed','seed',{}),fallback=f.step('fallback','read',{id:3});
 const dyn={id:'dynamic',op:'callFrom',tool:tool.id,schemaDigest:tool.schemaDigest,args:{},bindings:{id:ref('seed','id')}};
 const choose={id:'choose',op:'choose',condition:ref('seed','enabled'),equals:true,whenTrue:ref('dynamic','id'),whenFalse:ref('fallback','id')};
 const final={id:'final',op:'callFrom',tool:tool.id,schemaDigest:tool.schemaDigest,args:{},bindings:{id:ref('choose')}};
 // Raw scalar output is intentionally forbidden; strict engine still resolves
 // only the chosen branch and performs the dynamic lookup before blocking output.
 f.plan.steps=[seed,fallback,dyn,choose,final];f.plan.output=ref('final','id');
 let r=execute(f);assert.equal(r.status,'blocked');assert.equal(r.fixtureCalls,3);assert.equal(r.reason,'numeric output requires explicit count operator');
 f.fixture.responses[0].result.id=99;r=execute(f);assert.equal(r.status,'blocked');assert.equal(r.reason,'value does not match supported schema');
});
test('connected entrypoint refuses fixture extensions before discovery',async()=>{const f=setup();let calls=0;await assert.rejects(runConnectedReadOnly({...f,client:{request(){calls++;}}}),/fixture-only/);assert.equal(calls,0);});
