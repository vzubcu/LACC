import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {validateCatalog} from '../skills/lean-tool-execution/scripts/lte-catalog.mjs';
import {compilePlan,previewPlan,runFixture,checkSchema} from '../skills/lean-tool-execution/scripts/lte-engine.mjs';
const cli=fileURLToPath(new URL('../skills/lean-tool-execution/scripts/lte.mjs',import.meta.url));
const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const str={type:'string'},num={type:'integer'};
const ref=(step,...path)=>({step,path});
function fixture(n=4){
 const raw={schema:'lte.catalog.v1',connectors:[{id:'demo',revision:'a'.repeat(64),tools:[{name:'issues',description:'Synthetic issues',inputSchema:obj({}),outputSchema:obj({rows:{type:'array',items:obj({id:num,state:str,email:str})}}),annotations:{readOnlyHint:true}}]}]};
 const catalog=validateCatalog(raw),rev=catalog.revision;
 const policy={schema:'lte.policy.v1',catalogRevision:rev,allowedTools:['demo:issues'],limits:{maxSteps:32,maxCalls:64,maxRows:10000,maxValueBytes:1048576,maxTotalBytes:8388608,maxOutputBytes:8192,maxMs:120000},output:{fields:['id','email'],masked:['email'],maxRows:5}};
 const plan={schema:'lte.plan.v1',catalogRevision:rev,steps:[{id:'source',op:'call',tool:'demo:issues',schemaDigest:catalog.tools[0].schemaDigest,args:{}},{id:'open',op:'filter',input:ref('source','rows'),field:'state',equals:'open'}],output:ref('open')};
 const data={schema:'lte.fixture.v1',catalogRevision:rev,responses:[{tool:'demo:issues',args:{},result:{rows:Array.from({length:n},(_,i)=>({id:i,state:i%2?'closed':'open',email:'SECRET_CANARY_'+i}))}}]};
 return {raw,catalog,policy,plan,data};
}
function compiled(f){return compilePlan(f.plan,f.catalog,f.policy);}
function run(f){const c=compiled(f);return runFixture(c,f.data,c.planDigest);}
test('filter, projection and privacy are deterministic; no raw fixture response exposed',()=>{const f=fixture();const c=compiled(f),p=previewPlan(c);assert.equal(p.authorizationGranted,false);assert.equal(p.plannedCalls,1);const r=run(f);assert.equal(r.status,'complete');assert.deepEqual(r.output.value,[{id:0,email:'[REDACTED]'},{id:2,email:'[REDACTED]'}]);assert.equal(r.externalCalls,0);assert.doesNotMatch(JSON.stringify(r),/SECRET_CANARY/);});
test('10k rows reduce to exact count, not token estimates',()=>{const f=fixture(10000);f.plan.steps.push({id:'total',op:'count',input:ref('open')});f.plan.output=ref('total');const r=run(f);assert.equal(r.status,'complete');assert.equal(r.output.value,5000);assert.equal(r.tokenSavings,'NOT_MEASURED');});
test('row and byte bounds disclose partial output, not success',()=>{const f=fixture(20);let r=run(f);assert.equal(r.status,'partial');assert.equal(r.output.omitted,5);f.policy.limits.maxOutputBytes=700;r=run(f);assert.ok(Buffer.byteLength(JSON.stringify(r))<=700);assert.equal(r.status,'partial');});
test('reject cycles, dead steps, unknown references, denied calls, invalid args and changed schemas',()=>{for(const mutate of [f=>f.plan.steps[1].input=ref('open'),f=>f.plan.steps[1].input=ref('missing'),f=>f.plan.steps.push({id:'unused',op:'count',input:ref('open')}),f=>f.policy.allowedTools=[],f=>f.plan.steps[0].args={unexpected:1},f=>f.plan.steps[0].schemaDigest='f'.repeat(64),f=>f.plan.steps[0].op='eval']){const f=fixture();mutate(f);assert.throws(()=>compiled(f));}});
test('unsupported schema keywords rejected before dispatch',()=>{for(const s of [{type:'string',pattern:'.*'},{type:'object',properties:{}},{type:'string',$ref:'https://example.invalid'},{type:'array',items:{type:'string',format:'email'}}])assert.throws(()=>checkSchema(s));});
test('review digest binds policy and plan; missing response is blocked',()=>{const f=fixture(),c=compiled(f);f.policy.output.maxRows=1;assert.throws(()=>runFixture(compiled(f),f.data,c.planDigest),/digest mismatch/);f.data.responses=[];const r=run(f);assert.equal(r.status,'blocked');assert.equal(r.output,null);});
test('budget and invalid output schema fail closed without secrets',()=>{const f=fixture();f.policy.limits.maxValueBytes=10;let r=run(f);assert.equal(r.status,'blocked');assert.equal(r.output,null);f.data.responses[0].result.rows[0].extra='SECRET_CANARY';assert.throws(()=>run(f),/schema/);});
test('sort, group and take produce bounded deterministic values',()=>{const f=fixture();f.plan.steps.push({id:'sort',op:'sort',input:ref('open'),field:'id',direction:'desc'},{id:'first',op:'take',input:ref('sort'),limit:1});f.plan.output=ref('first');assert.equal(run(f).output.value[0].id,2);f.plan.steps=f.plan.steps.slice(0,2);f.plan.steps.push({id:'group',op:'groupCount',input:ref('open'),field:'state'});f.plan.output=ref('group');f.policy.output={fields:['key','count'],masked:[],maxRows:5};assert.deepEqual(run(f).output.value,[{key:'open',count:2}]);});
test('join rejects fanout and collision; supports explicit projection',()=>{const f=fixture();f.plan.steps.push({id:'right',op:'project',input:ref('open'),fields:['id']},{id:'join',op:'join',left:ref('open'),right:ref('right'),leftKey:'id',rightKey:'id',rightFields:[]});f.plan.output=ref('join');assert.equal(run(f).output.value.length,2);f.plan.steps.at(-1).rightFields=['id'];assert.equal(run(f).status,'blocked');});
test('CLI preview and run are offline and require exact digest',t=>{const f=fixture(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'lte-engine-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));for(const [name,v] of Object.entries({catalog:f.raw,policy:f.policy,plan:f.plan,fixture:f.data}))fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(v));const invoke=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8',timeout:10000});const common=['--catalog','catalog.json','--policy','policy.json'];const p=invoke('plan','preview','--file','plan.json',...common);assert.equal(p.status,0,p.stderr);const digest=JSON.parse(p.stdout).planDigest;const r=invoke('run','--plan','plan.json','--fixture','fixture.json','--expect',digest,...common);assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).status,'complete');assert.doesNotMatch(r.stdout,/SECRET_CANARY/);assert.deepEqual(fs.readdirSync(dir).sort(),['catalog.json','fixture.json','plan.json','policy.json']);});
