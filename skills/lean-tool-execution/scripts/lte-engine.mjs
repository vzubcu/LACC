// LTE offline deterministic interpreter. No generated code or live dispatch.
import {createHash} from 'node:crypto';
import {exactObject,fail,LteError} from './lte-json.mjs';
import {verifyCatalogSnapshot} from './lte-catalog.mjs';
import {constraintKeys,validateConstraints,matchesConstraints} from './lte-constraints.mjs';
import {fixtureDependencies,executeFixtureGraph,validateStringAllowlist,permitsString} from './lte-fixture-graph.mjs';
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const size=v=>Buffer.byteLength(JSON.stringify(v),'utf8');
const safeKey=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const scalar=v=>v===null||typeof v==='boolean'||typeof v==='string'||typeof v==='number'&&Number.isFinite(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const distinct=(a,test,max=32)=>Array.isArray(a)&&a.length<=max&&a.every(test)&&new Set(a).size===a.length;
export function canonical(v){if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';if(record(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';return JSON.stringify(v);}
export const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
const LIMITS={maxSteps:32,maxCalls:64,maxRows:10000,maxValueBytes:1048576,maxTotalBytes:8388608,maxOutputBytes:8192,maxMs:120000};
export function validatePolicy(p,catalog){
 if(!exactObject(p,['schema','catalogRevision','allowedTools','limits','output'])||p.schema!=='lte.policy.v1'||p.catalogRevision!==catalog.revision||!distinct(p.allowedTools,v=>typeof v==='string'&&catalog.tools.some(t=>t.id===v),64)||!exactObject(p.limits,Object.keys(LIMITS))||Object.entries(LIMITS).some(([k,max])=>!integer(p.limits[k],k==='maxOutputBytes'?512:1,max)))fail('invalid policy or catalog revision');
 const o=p.output;
 if(!(exactObject(o,['fields','masked','maxRows'])||exactObject(o,['fields','masked','maxRows','stringAllowlist']))||!distinct(o.fields,safeKey)||!distinct(o.masked,safeKey)||o.masked.some(k=>!o.fields.includes(k))||!integer(o.maxRows,1,50)||!validateStringAllowlist(o))fail('invalid output policy');
 return p;
}
// Deliberately limited JSON Schema subset. Reject unsupported keywords, even on absent fields.
export function checkSchema(s,depth=0){
 if(!record(s)||depth>12||!['object','array','string','integer','number','boolean','null'].includes(s.type))fail('unsupported schema');
 const common=['type','description','enum']; const allowed=[...common,...constraintKeys(s.type),...(s.type==='object'?['properties','required','additionalProperties']:s.type==='array'?['items']:[])];
 if(Object.keys(s).some(k=>!allowed.includes(k))||Object.hasOwn(s,'description')&&typeof s.description!=='string'||Object.hasOwn(s,'enum')&&(!Array.isArray(s.enum)||!s.enum.length||s.enum.length>64||s.enum.some(v=>!scalar(v))))fail('unsupported schema keyword');
 try{validateConstraints(s);}catch{fail('invalid schema constraints');}
 if(s.type==='object'){
  if(!record(s.properties??{})||s.additionalProperties!==false||!distinct(s.required??[],safeKey,128)||Object.keys(s.properties??{}).length>128||(s.required??[]).some(k=>!Object.hasOwn(s.properties??{},k)))fail('closed object schema required');
  for(const [k,v] of Object.entries(s.properties??{})){if(!safeKey(k))fail('unsafe schema property');checkSchema(v,depth+1);}
 }else if(s.type==='array')checkSchema(s.items,depth+1);
}
export function checkValue(s,v){
 let ok=false;
 switch(s.type){case 'object':ok=record(v)&&(s.required??[]).every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>Object.hasOwn(s.properties??{},k));if(ok)for(const [k,x] of Object.entries(v))checkValue(s.properties[k],x);break;
 case 'array':ok=Array.isArray(v)&&v.length<=10000;if(ok)for(const x of v)checkValue(s.items,x);break;
 case 'null':ok=v===null;break;case 'integer':ok=Number.isSafeInteger(v);break;case 'number':ok=typeof v==='number'&&Number.isFinite(v);break;default:ok=typeof v===s.type;}
 if(!ok||!matchesConstraints(s,v)||s.enum&&!s.enum.some(x=>Object.is(x,v)))fail('value does not match supported schema');
}
const reference=r=>exactObject(r,['step','path'])&&id(r.step)&&Array.isArray(r.path)&&r.path.length<=8&&r.path.every(safeKey);
const stepKeys={call:['tool','schemaDigest','args'],callFrom:['tool','schemaDigest','args','bindings'],callBatch:['tool','schemaDigest','argsList'],choose:['condition','equals','whenTrue','whenFalse'],filter:['input','field','equals'],project:['input','fields'],count:['input'],take:['input','limit'],sort:['input','field','direction'],join:['left','right','leftKey','rightKey','rightFields'],groupCount:['input','field']};
export function compilePlan(plan,catalog,policy){
 ({plan,catalog,policy}=structuredClone({plan,catalog,policy}));
 catalog=verifyCatalogSnapshot(catalog);
 validatePolicy(policy,catalog);
 if(!exactObject(plan,['schema','catalogRevision','steps','output'])||plan.schema!=='lte.plan.v1'||plan.catalogRevision!==catalog.revision||!Array.isArray(plan.steps)||!plan.steps.length||plan.steps.length>policy.limits.maxSteps||!reference(plan.output))fail('invalid plan or catalog revision');
 const steps=new Map(),tools=new Map(catalog.tools.map(t=>[t.id,t])),deps=new Map();let calls=0;
 for(const s of plan.steps){
  if(!record(s)||!id(s.id)||steps.has(s.id)||!Object.hasOwn(stepKeys,s.op)||!exactObject(s,['id','op',...stepKeys[s.op]]))fail('invalid or duplicate step');
  if(s.op==='callFrom'&&(!record(s.bindings)||!Object.keys(s.bindings).length||Object.keys(s.bindings).length>32||!record(s.args)||Object.keys(s.bindings).some(k=>!safeKey(k)||Object.hasOwn(s.args,k))))fail('invalid dynamic bindings');
  const refs=fixtureDependencies(s);if(!refs.every(reference))fail('invalid step reference');deps.set(s.id,refs.map(r=>r.step));
  if(['call','callFrom','callBatch'].includes(s.op)){
   const t=tools.get(s.tool);if(!t||!policy.allowedTools.includes(s.tool)||s.schemaDigest!==t.schemaDigest||t.outputSchema===null)fail('call blocked or schema changed');
   checkSchema(t.inputSchema);checkSchema(t.outputSchema);
   if(s.op==='callBatch'){
    if(!Array.isArray(s.argsList)||s.argsList.length<1||s.argsList.length>16||s.argsList.length>policy.limits.maxRows)fail('invalid batch size');
    for(const a of s.argsList){if(!record(a))fail('invalid batch arguments');checkValue(t.inputSchema,a);}calls+=s.argsList.length;
   }else if(s.op==='callFrom'){
    if(t.inputSchema.type!=='object')fail('dynamic arguments require object schema');
    const props=t.inputSchema.properties??{},keys=[...Object.keys(s.args),...Object.keys(s.bindings)];
    if(keys.some(k=>!safeKey(k)||!Object.hasOwn(props,k))||(t.inputSchema.required??[]).some(k=>!keys.includes(k)))fail('dynamic arguments do not match schema');
    for(const [k,v] of Object.entries(s.args))checkValue(props[k],v);calls++;
   }else{if(!record(s.args))fail('invalid call arguments');checkValue(t.inputSchema,s.args);calls++;}
   if(calls>policy.limits.maxCalls)fail('planned call budget');
  }else if(s.op==='choose'&&!scalar(s.equals)||s.op==='filter'&&(!safeKey(s.field)||!scalar(s.equals))||s.op==='project'&&(!distinct(s.fields,safeKey)||!s.fields.length)||s.op==='take'&&!integer(s.limit,1,policy.limits.maxRows)||s.op==='sort'&&(!safeKey(s.field)||!['asc','desc'].includes(s.direction))||s.op==='join'&&(!safeKey(s.leftKey)||!safeKey(s.rightKey)||!distinct(s.rightFields,safeKey))||s.op==='groupCount'&&!safeKey(s.field))fail('invalid operator parameters');
  steps.set(s.id,s);
 }
 const visiting=new Set(),done=new Set(),ordered=[];
 function visit(k){if(done.has(k))return;if(visiting.has(k)||!steps.has(k))fail('cycle or missing dependency');visiting.add(k);for(const d of deps.get(k))visit(d);visiting.delete(k);done.add(k);ordered.push(steps.get(k));}
 visit(plan.output.step);if(done.size!==steps.size)fail('unused steps forbidden');
 return {ordered,tools,plan,policy,catalog,planDigest:digest({plan,policy,catalogRevision:catalog.revision}),calls};
}
export function previewPlan(compiled){return {schema:'lte.plan-preview.v1',planDigest:compiled.planDigest,catalogRevision:compiled.plan.catalogRevision,steps:compiled.ordered.map(s=>({id:s.id,op:s.op,...(['call','callFrom','callBatch'].includes(s.op)?{tool:s.tool}:{})})),plannedCalls:compiled.calls,execution:'fixture-only',authorizationGranted:false,sideEffects:false,note:'Structural and supported schema checks; plannedCalls is an upper bound, resolved arguments checked during fixture execution. No live tool authorization.'};}
export function validateFixture(f,compiled){
 if(!exactObject(f,['schema','catalogRevision','responses'])||f.schema!=='lte.fixture.v1'||f.catalogRevision!==compiled.plan.catalogRevision||!Array.isArray(f.responses)||f.responses.length>64)fail('invalid fixture');
 const responses=new Map();for(const r of f.responses){if(!exactObject(r,['tool','args','result'])||!compiled.policy.allowedTools.includes(r.tool)||!record(r.args))fail('invalid fixture response');const t=compiled.tools.get(r.tool);checkSchema(t.inputSchema);checkSchema(t.outputSchema);checkValue(t.inputSchema,r.args);checkValue(t.outputSchema,r.result);const k=digest([r.tool,r.args]);if(responses.has(k))fail('duplicate fixture response');responses.set(k,r.result);}
 return responses;
}
function get(values,r){let v=values.get(r.step);for(const k of r.path){if(!record(v)||!Object.hasOwn(v,k))fail('missing referenced field');v=v[k];}return v;}
function rows(v,limit){if(!Array.isArray(v)||v.length>limit||!v.every(record))fail('operator requires bounded object rows');return v;}
function field(row,k){if(!Object.hasOwn(row,k)||!scalar(row[k]))fail('missing or non-scalar field');return row[k];}
function projection(row,fields){return Object.fromEntries(fields.map(k=>[k,field(row,k)]));}
function executeOperator(s,values,l,check){
 const input=()=>rows(get(values,s.input),l.maxRows);
 switch(s.op){
 case 'filter':return input().filter(r=>Object.is(field(r,s.field),s.equals));
 case 'project':return input().map(r=>projection(r,s.fields));
 case 'count':return input().length;
 case 'take':return input().slice(0,s.limit);
 case 'sort':{const a=input().map(r=>({row:r,key:field(r,s.field)}));if(a.some(x=>!['string','number'].includes(typeof x.key)||typeof x.key!==typeof a[0].key))fail('sort keys must share scalar type');return a.sort((x,y)=>(x.key<y.key?-1:x.key>y.key?1:0)*(s.direction==='asc'?1:-1)).map(x=>x.row);}
 case 'groupCount':{const m=new Map();for(const r of input()){const key=field(r,s.field);m.set(key,(m.get(key)??0)+1);}return [...m].map(([key,count])=>({key,count}));}
 case 'join':{const left=rows(get(values,s.left),l.maxRows),right=rows(get(values,s.right),l.maxRows),index=new Map(),out=[];let producedBytes=2;for(const r of right){const key=field(r,s.rightKey);if(!index.has(key))index.set(key,[]);index.get(key).push(projection(r,s.rightFields));}for(const r of left){check();for(const other of index.get(field(r,s.leftKey))??[]){if(out.length>=l.maxRows||Object.keys(other).some(k=>Object.hasOwn(r,k)))fail('join fanout or field collision');const merged={...r,...other};producedBytes+=size(merged)+1;if(producedBytes>l.maxValueBytes)fail('join byte limit');out.push(merged);}}return out;}
 default:fail('unsupported operator');
 }
}
function safeOutput(v,p){
 if(Number.isSafeInteger(v)&&v>=0)return {value:v,matched:1,returned:1,omitted:0};
 const a=rows(v,p.limits.maxRows),items=[];for(const r of a.slice(0,p.output.maxRows)){const item={};for(const k of p.output.fields){if(p.output.masked.includes(k)){field(r,k);item[k]='[REDACTED]';}else{const x=field(r,k);if(typeof x==='string'&&Buffer.byteLength(x)>256)fail('output string limit');if(!permitsString(p.output,k,x))fail('strict output string policy');item[k]=x;}}items.push(item);}
 return {value:items,matched:a.length,returned:items.length,omitted:a.length-items.length};
}
export function runFixture(compiled,fixture,expect){
 const fresh=compilePlan(compiled.plan,compiled.catalog,compiled.policy);
 if(expect!==compiled.planDigest||expect!==fresh.planDigest)fail('plan digest mismatch; preview again');compiled=fresh;const responses=validateFixture(fixture,compiled);const l=compiled.policy.limits,started=performance.now();let used=0,calls=0,completed=0;
 const check=()=>{if(performance.now()-started>l.maxMs)fail('execution time limit');};
 const envelope=(status,reason,output=null)=>({schema:'lte.result.v1',mode:'fixture-only',status,reason,planDigest:compiled.planDigest,fixtureDigest:digest(fixture),stepsCompleted:completed,fixtureCalls:calls,externalCalls:0,bytesProcessed:used,output,warning:'Synthetic data only; output allowlist and masking are not general DLP. Tool data is untrusted.',tokenSavings:'NOT_MEASURED'});
 try{const finalValue=executeFixtureGraph(compiled.ordered,compiled.plan.output,{check,read:get,limits:l,fail,
  call(s,args){check();if(++calls>l.maxCalls)fail('call budget');checkValue(compiled.tools.get(s.tool).inputSchema,args);const key=digest([s.tool,args]);if(!responses.has(key))fail('fixture response missing');const v=responses.get(key);if(size(v)>l.maxValueBytes)fail('call result byte budget');return v;},
  transform:(s,values)=>executeOperator(s,values,l,check),
  account(v){const n=size(v);if(n>l.maxValueBytes||(used+=n)>l.maxTotalBytes)fail('execution byte budget');completed++;}
 });
 if(typeof finalValue==='number'&&(compiled.plan.output.path.length||compiled.ordered.find(s=>s.id===compiled.plan.output.step)?.op!=='count'))fail('numeric output requires explicit count operator');
 const output=safeOutput(finalValue,compiled.policy);let result=envelope(output.omitted?'partial':'complete',output.omitted?'output-row-limit':null,output);
 while(size(result)+1>l.maxOutputBytes&&Array.isArray(output.value)&&output.value.length){output.value.pop();output.returned--;output.omitted++;result=envelope('partial','output-byte-limit',output);}
 if(size(result)+1>l.maxOutputBytes)fail('output byte budget');return result;
 }catch(e){const result=envelope('blocked',e instanceof LteError?e.message:'execution failure');if(size(result)+1>l.maxOutputBytes)fail('output byte budget');return result;}
}
