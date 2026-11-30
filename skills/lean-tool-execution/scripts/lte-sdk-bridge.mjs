// Explicit adapter for an already-connected, operator-owned SDK client.
// No credentials, connection, installation or SDK import. Host owns transport limits.
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const toolName=v=>typeof v==='string'&&/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,95}$/.test(v);
const error=message=>new Error('LTE SDK bridge: '+message);
function jsonCopy(value,limit){
 const text=JSON.stringify(value);
 if(typeof text!=='string'||Buffer.byteLength(text)>limit)throw error('JSON byte limit');
 const copy=JSON.parse(text);let nodes=0;
 function visit(v,depth){
  if(++nodes>200000||depth>24)throw error('JSON complexity limit');
  if(v&&typeof v==='object')for(const k of Object.keys(v)){
   if(['__proto__','constructor','prototype'].includes(k))throw error('unsafe JSON key');visit(v[k],depth+1);
  }
 }
 visit(copy,0);return {copy,bytes:Buffer.byteLength(text)};
}
function checkRequest(q,allowed){
 if(!record(q)||Object.keys(q).length!==2||!Object.hasOwn(q,'method')||!Object.hasOwn(q,'params')||!record(q.params))throw error('invalid request');
 const p=q.params;
 if(q.method==='tools/list'){
  if(Object.keys(p).some(k=>k!=='cursor')||Object.hasOwn(p,'cursor')&&(typeof p.cursor!=='string'||Buffer.byteLength(p.cursor)>1024))throw error('invalid list request');
 }else if(q.method==='tools/call'){
  if(Object.keys(p).length!==2||!toolName(p.name)||!allowed.has(p.name)||!record(p.arguments))throw error('tool not allowed');
 }else throw error('unsupported method');
}
function checkResponse(method,v){
 if(!record(v)||Object.hasOwn(v,'inputRequests')||Object.hasOwn(v,'inputRequired')||Object.hasOwn(v,'input_required')||Object.hasOwn(v,'requestState')||Object.hasOwn(v,'task')||Object.hasOwn(v,'resultType')&&v.resultType!=='complete')throw error('unsupported interactive or task result');
 if(method==='tools/list'&&!Array.isArray(v.tools))throw error('invalid list result');
 if(method==='tools/call'&&(v.isError===true||!record(v.structuredContent)))throw error('structured result unavailable');
}
export function createSdkBridge({sdk,family,schemas,authorize,readOnlyTools=[],maxRequests=64,maxBytes=8388608,maxResponseBytes=1048576,timeoutMs=120000}={}){
 if(!sdk||typeof sdk.request!=='function'||!['v1','v2'].includes(family)||typeof authorize!=='function'||family==='v1'&&(!schemas?.list||!schemas?.call)||family==='v2'&&schemas!==undefined||!Array.isArray(readOnlyTools)||readOnlyTools.length>64||!readOnlyTools.every(toolName)||new Set(readOnlyTools).size!==readOnlyTools.length||!integer(maxRequests,1,64)||!integer(maxBytes,1,8388608)||!integer(maxResponseBytes,1,1048576)||!integer(timeoutMs,1,120000))throw error('invalid explicit bridge configuration');
 const allowed=new Set(readOnlyTools),deadline=performance.now()+timeoutMs,send=sdk.request.bind(sdk),listSchema=schemas?.list,callSchema=schemas?.call;
 let requests=0,bytes=0,busy=false,sealed=false;
 const stats=()=>({schema:'lte.sdk-bridge-stats.v1',family,requests,bytes,sealed,busy,transportEvidence:'operator-owned-unverified'});
 async function request(q,options={}){
  if(sealed||busy)throw error('bridge sealed or busy');
  busy=true;let timer,listener,controller;
  try{
   const {copy,bytes:requestBytes}=jsonCopy(q,32768);checkRequest(copy,allowed);
   const upstream=options.signal;
   if(upstream!==undefined&&!(upstream instanceof AbortSignal))throw error('invalid cancellation signal');
   if(options.timeout!==undefined&&!integer(options.timeout,1,120000))throw error('invalid request timeout');
   if(upstream?.aborted||performance.now()>=deadline||requests>=maxRequests||bytes+requestBytes>=maxBytes)throw error('session budget or cancellation');
   // This synchronous callback must originate from the host's trusted approval boundary.
   // Its copy cannot mutate the exact arguments sent to the client.
   const approved=authorize(structuredClone(copy));
   if(approved!==true){if(approved instanceof Promise)void approved.catch(()=>{});throw error('host denied request');}
   const ms=Math.floor(Math.min(30000,options.timeout??30000,deadline-performance.now()));
   if(ms<1||upstream?.aborted)throw error('session expired or cancelled');
   controller=new AbortController();
   const interrupted=new Promise((_,reject)=>{
    listener=()=>{controller.abort();reject(error('request interrupted; outcome unknown'));};
    upstream?.addEventListener('abort',listener,{once:true});
    timer=setTimeout(listener,ms);
   });
   if(upstream?.aborted){listener();await interrupted;}
   const sdkOptions={signal:controller.signal,timeout:ms,resetTimeoutOnProgress:false};
   requests++;bytes+=requestBytes;
   const operation=Promise.resolve().then(()=>{
    if(controller.signal.aborted)throw error('request cancelled');
    return family==='v1'?send(copy,copy.method==='tools/list'?listSchema:callSchema,sdkOptions):send(copy,sdkOptions);
   });
   const raw=await Promise.race([operation,interrupted]);
   if(controller.signal.aborted||performance.now()>=deadline)throw error('request interrupted; outcome unknown');
   const result=jsonCopy(raw,Math.min(maxResponseBytes,maxBytes-bytes));bytes+=result.bytes;
   checkResponse(copy.method,result.copy);return result.copy;
  }catch{
   // Fail closed and never retry automatically. Do not echo SDK errors or payloads.
   sealed=true;controller?.abort();throw error('request blocked or outcome unavailable; do not retry automatically');
  }finally{clearTimeout(timer);if(listener)options.signal?.removeEventListener('abort',listener);busy=false;}
 }
 return Object.freeze({request,stats});
}
