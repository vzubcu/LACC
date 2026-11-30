// Optional embedding adapter. The operator supplies an already-connected trusted SDK
// client; this module never opens a connection, launches a server or obtains credentials.
import {compilePlan,digest,checkValue,runFixture} from './lte-engine.mjs';
import {validateCatalog} from './lte-catalog.mjs';
import {exactObject,fail,LteError,parseBoundedJson} from './lte-json.mjs';
const size=v=>Buffer.byteLength(JSON.stringify(v),'utf8');
const allowedHints=['readOnlyHint','destructiveHint','idempotentHint','openWorldHint'];
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function bounded(value,max){const text=JSON.stringify(value);if(typeof text!=='string'||Buffer.byteLength(text)>max)fail('connector response byte limit');return parseBoundedJson(Buffer.from(text),max,200000);}
// This is an application-level deadline; cancellation cannot undo upstream effects.
async function request(client,method,params,deadline){
 const ms=Math.min(30000,Math.floor(deadline-performance.now()));if(ms<1)fail('connector time limit');
 const controller=new AbortController();let timer;
 try{return await Promise.race([Promise.resolve().then(()=>client.request({method,params},{signal:controller.signal,timeout:ms,resetTimeoutOnProgress:false})),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new LteError('connector deadline exceeded'));},ms);})]);}
 finally{clearTimeout(timer);}
}
function normalizeTool(t){
 if(!record(t)||Object.keys(t).some(k=>!['name','description','inputSchema','outputSchema','annotations','title'].includes(k)))fail('unsupported live tool metadata');
 const a=t.annotations??{};if(!record(a)||Object.keys(a).some(k=>!allowedHints.includes(k)&&k!=='title'))fail('unsupported live annotations');
 return {name:t.name,description:t.description??'',inputSchema:t.inputSchema,outputSchema:t.outputSchema??null,annotations:Object.fromEntries(Object.entries(a).filter(([k])=>allowedHints.includes(k)))};
}
async function discover(client,identity,deadline){
 const tools=[],seen=new Set();let cursor,total=0,pages=0;
 do{
  if(++pages>16)fail('connector page limit');const raw=bounded(await request(client,'tools/list',cursor===undefined?{}:{cursor},deadline),1048576);
  total+=size(raw);if(total>2097152||!Array.isArray(raw.tools)||tools.length+raw.tools.length>1000)fail('connector catalog limit');
  tools.push(...raw.tools.map(normalizeTool));cursor=raw.nextCursor;
  if(cursor!==undefined){if(typeof cursor!=='string'||Buffer.byteLength(cursor)>1024||seen.has(cursor))fail('invalid or repeated cursor');seen.add(cursor);}
 }while(cursor!==undefined);
 return {catalog:validateCatalog({schema:'lte.catalog.v1',connectors:[{...identity,tools}]}),pages};
}
// Explicit discovery for trusted embedding code. Use a bridge with list-only approval.
// The returned catalog stays in the embedding process; do not emit raw schemas to the model.
export async function captureConnectedCatalog({client,identity,maxMs=30000}={}){
 if(!client||typeof client.request!=='function'||!exactObject(identity,['id','revision'])||typeof identity.id!=='string'||!/^[a-z][a-z0-9_-]{0,47}$/.test(identity.id)||typeof identity.revision!=='string'||!/^[a-f0-9]{64}$/.test(identity.revision)||!Number.isSafeInteger(maxMs)||maxMs<1||maxMs>120000)fail('invalid explicit discovery scope');
 return discover(client,structuredClone(identity),performance.now()+maxMs);
}
// Explicit trusted embedding boundary, not an authorization protocol. A review object
// must originate from the operator's authorization mechanism, never from model data.
export async function runConnectedReadOnly({client,identity,catalog,plan,policy,review,now=Date.now}){
 if(!client||typeof client.request!=='function'||!exactObject(identity,['id','revision'])||catalog.connectorCount!==1||catalog.tools.some(t=>t.connector!==identity.id||t.connectorRevision!==identity.revision))fail('explicit single connector required');
 const compiled=compilePlan(plan,catalog,policy);
 if(compiled.ordered.some(s=>['callFrom','callBatch','choose'].includes(s.op)))fail('dynamic, conditional and batch plans are fixture-only');
 const calls=compiled.ordered.filter(s=>s.op==='call'),keys=calls.map(s=>digest([s.tool,s.args]));
 const unique=[...new Set(calls.map(s=>s.tool))].sort();
 if(calls.some(s=>{const t=compiled.tools.get(s.tool);return t.annotations.readOnlyHint!==true||t.annotations.destructiveHint===true;}))fail('live effect not declared read-only');
 if(!exactObject(review,['schema','planDigest','connectorRevision','readOnlyTools','expiresAt'])||review.schema!=='lte.connected-review.v1'||review.planDigest!==compiled.planDigest||review.connectorRevision!==identity.revision||!Number.isSafeInteger(review.expiresAt)||review.expiresAt<=now()||review.expiresAt>now()+300000||!Array.isArray(review.readOnlyTools)||JSON.stringify(review.readOnlyTools)!==JSON.stringify(unique)||new Set(keys).size!==keys.length)fail('explicit reviewed read-only plan required');
 // Capture input values to prevent concurrent mutation of caller-owned objects.
 const approved=structuredClone({identity,catalog,plan,policy,review});const frozen=compilePlan(approved.plan,approved.catalog,approved.policy);
 const deadline=performance.now()+approved.policy.limits.maxMs;let externalCalls=0,discoveryPages=0,rawBytes=0;const responses=[];
 const errorResult=(reason,status='blocked')=>({schema:'lte.connected-result.v1',mode:'explicit-read-only-client',status,reason,externalCalls,discoveryPages,output:null,tokenSavings:'NOT_MEASURED',warning:'No retry; upstream effects cannot be undone. Transport and operator authorization remain host responsibilities.'});
 try{
  const live=await discover(client,approved.identity,deadline);discoveryPages=live.pages;if(live.catalog.revision!==approved.catalog.revision)fail('live catalog changed; review again');
  for(const s of frozen.ordered.filter(x=>x.op==='call')){
   if(now()>=approved.review.expiresAt||performance.now()>=deadline||externalCalls>=approved.policy.limits.maxCalls)fail('review or execution budget expired');
   const t=frozen.tools.get(s.tool);if(t.annotations.readOnlyHint!==true||t.annotations.destructiveHint===true)fail('live effect not declared read-only');
   // Independent review is still required: annotations are untrusted hints.
   let result;externalCalls++;
   try{result=bounded(await request(client,'tools/call',{name:t.name,arguments:s.args},deadline),approved.policy.limits.maxValueBytes);}
   catch{return errorResult('call outcome unavailable','unknown_effect');}
   if(result.isError===true||!record(result.structuredContent)||Object.hasOwn(result,'inputRequired')||Object.hasOwn(result,'input_required')||Object.hasOwn(result,'inputRequests')||Object.hasOwn(result,'requestState')||Object.hasOwn(result,'task')||Object.hasOwn(result,'resultType')&&result.resultType!=='complete')return errorResult('tool error or unsupported response','unknown_effect');
   rawBytes+=size(result);if(rawBytes>approved.policy.limits.maxTotalBytes)return errorResult('connector byte budget exhausted','unknown_effect');
   try{checkValue(t.outputSchema,result.structuredContent);}catch{return errorResult('structured output rejected','unknown_effect');}
   responses.push({tool:s.tool,args:s.args,result:result.structuredContent});
  }
  const fixture={schema:'lte.fixture.v1',catalogRevision:approved.catalog.revision,responses};
  const local=runFixture(frozen,fixture,frozen.planDigest);
  const {fixtureDigest,fixtureCalls,mode,warning,...rest}=local;
  const result={...rest,schema:'lte.connected-result.v1',mode:'explicit-read-only-client',externalCalls,discoveryPages,rawBytes,warning:'Output field policy is not general DLP; upstream completeness and transport bounds depend on the authorized host.'};
  if(size(result)+1>approved.policy.limits.maxOutputBytes)return errorResult('connected output byte budget');return result;
 }catch(e){return errorResult(e instanceof LteError?e.message:'connector failure',externalCalls?'unknown_effect':'blocked');}
}
