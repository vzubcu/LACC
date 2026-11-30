// Self-contained synthetic demonstration; no files, network or external tools.
import {validateCatalog} from './lte-catalog.mjs';
import {compilePlan,runFixture} from './lte-engine.mjs';
export function demo(){
 const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
 const catalog=validateCatalog({schema:'lte.catalog.v1',connectors:[{id:'demo',revision:'0'.repeat(64),tools:[{name:'issues',description:'Synthetic issues',inputSchema:obj({}),outputSchema:obj({rows:{type:'array',items:obj({id:{type:'integer'},state:{type:'string'}})}}),annotations:{readOnlyHint:true}}]}]});
 const revision=catalog.revision,policy={schema:'lte.policy.v1',catalogRevision:revision,allowedTools:['demo:issues'],limits:{maxSteps:32,maxCalls:64,maxRows:10000,maxValueBytes:1048576,maxTotalBytes:8388608,maxOutputBytes:8192,maxMs:120000},output:{fields:[],masked:[],maxRows:5}};
 const plan={schema:'lte.plan.v1',catalogRevision:revision,steps:[{id:'source',op:'call',tool:'demo:issues',schemaDigest:catalog.tools[0].schemaDigest,args:{}},{id:'open',op:'filter',input:{step:'source',path:['rows']},field:'state',equals:'open'},{id:'count',op:'count',input:{step:'open',path:[]}}],output:{step:'count',path:[]}};
 const fixture={schema:'lte.fixture.v1',catalogRevision:revision,responses:[{tool:'demo:issues',args:{},result:{rows:Array.from({length:10000},(_,id)=>({id,state:id%2?'closed':'open'}))}}]};
 const compiled=compilePlan(plan,catalog,policy),result=runFixture(compiled,fixture,compiled.planDigest);
 return {schema:'lte.demo.v1',status:result.status==='complete'&&result.output?.value===5000?'complete':'blocked',syntheticRows:10000,expectedOpen:5000,result};
}
