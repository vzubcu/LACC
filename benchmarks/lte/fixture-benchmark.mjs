// Deterministic offline byte/quality benchmark, not a token or host benchmark.
import {validateCatalog,searchTools} from '../../skills/lean-tool-execution/scripts/lte-catalog.mjs';
import {compilePlan,runFixture} from '../../skills/lean-tool-execution/scripts/lte-engine.mjs';
const bytes=v=>Buffer.byteLength(JSON.stringify(v));
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const tool=i=>({name:'issues_'+String(i).padStart(4,'0'),description:'Synthetic issue collection',inputSchema:obj({}),outputSchema:obj({rows:{type:'array',items:obj({id:{type:'integer'},state:{type:'string'}})}}),annotations:{readOnlyHint:true}});
const raw=n=>({schema:'lte.catalog.v1',connectors:[{id:'demo',revision:'a'.repeat(64),tools:Array.from({length:n},(_,i)=>tool(i))}]});
const catalogResults=[10,100,1000].map(n=>{const v=raw(n),c=validateCatalog(v),r=searchTools(c,{query:'issues',limit:5});if(r.matched!==n||r.returned!==5)throw Error('catalog oracle failed');return {tools:n,snapshotBytes:bytes(v),searchOutputBytes:Buffer.byteLength(JSON.stringify(r,null,2)+'\n'),matched:r.matched,returned:r.returned};});
const catalog=validateCatalog(raw(1)),rev=catalog.revision,policy={schema:'lte.policy.v1',catalogRevision:rev,allowedTools:['demo:issues_0000'],limits:{maxSteps:32,maxCalls:64,maxRows:10000,maxValueBytes:1048576,maxTotalBytes:8388608,maxOutputBytes:8192,maxMs:120000},output:{fields:[],masked:[],maxRows:5}};
const ref=(step,...path)=>({step,path});
const plan={schema:'lte.plan.v1',catalogRevision:rev,steps:[{id:'source',op:'call',tool:'demo:issues_0000',schemaDigest:catalog.tools[0].schemaDigest,args:{}},{id:'open',op:'filter',input:ref('source','rows'),field:'state',equals:'open'},{id:'count',op:'count',input:ref('open')}],output:ref('count')};
const compiled=compilePlan(plan,catalog,policy);
const rowResults=[100,10000].map(n=>{const data={rows:Array.from({length:n},(_,i)=>({id:i,state:i%2?'closed':'open'}))};const fixture={schema:'lte.fixture.v1',catalogRevision:rev,responses:[{tool:'demo:issues_0000',args:{},result:data}]};const result=runFixture(compiled,fixture,compiled.planDigest);if(result.status!=='complete'||result.output.value!==n/2)throw Error('row oracle failed');return {rows:n,rawResultBytes:bytes(data),resultBytes:bytes(result)+1,count:result.output.value,quality:'fixture-oracle-pass'};});
process.stdout.write(JSON.stringify({schema:'lte.fixture-benchmark.v1',catalogResults,rowResults,tokenSavings:'NOT_MEASURED',cost:'NOT_MEASURED',note:'Byte counts only; no model, network or MCP host measured.'},null,2)+'\n');
