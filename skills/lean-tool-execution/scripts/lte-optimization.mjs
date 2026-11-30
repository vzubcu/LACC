// Advisory optimization and bounded session-local result cache. No live dispatch.
import {createHash} from 'node:crypto';
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const num=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const fail=()=>{throw Error('invalid optimization input');};
export function adviseExecution({tools,estimatedBytes,repeated,reviewedFixture,nativeVerified}={}){
 if(!num(tools,1,10000)||!num(estimatedBytes,0,1000000000)||![repeated,reviewedFixture,nativeVerified].every(v=>typeof v==='boolean'))fail();
 const route=tools<=3&&estimatedBytes<=8192?'direct-native':repeated&&reviewedFixture?'reviewed-fixture':nativeVerified?'evaluate-native-code-mode':'bounded-offline-plan';
 return {schema:'lte.adaptive-advice.v1',route,authorizationGranted:false,executionAvailable:false,tokenSavings:'NOT_MEASURED',note:'Caller evidence is not verified by LTE; never bypass host permissions.'};
}
// Cache only explicitly approved, already projected synthetic outputs, not raw MCP results.
// Every read is scoped to exact revision, policy, fixture and plan digests. No persistence.
export function createFixtureCache({scope,maxEntries=16,maxBytes=65536,ttlMs=30000,clock=()=>performance.now()}={}){
 if(!sha(scope)||!num(maxEntries,1,64)||!num(maxBytes,512,1048576)||!num(ttlMs,1,300000)||typeof clock!=='function')fail();const entries=new Map();let bytes=0,last=-Infinity;
 const now=()=>{const t=clock();if(!Number.isFinite(t)||t<last){entries.clear();bytes=0;fail();}last=t;return t;};
 const key=k=>{if(!Array.isArray(k)||k.length!==5||!k.every(sha)||k[0]!==scope)fail();return createHash('sha256').update(k.join(':')).digest('hex');};
 function remove(k){const e=entries.get(k);if(e){bytes-=e.bytes;entries.delete(k);}}
 function sweep(t){for(const [k,e] of entries)if(t>=e.expires)remove(k);}
 return Object.freeze({put(k,result,{reviewedSynthetic=false}={}){const id=key(k),t=now();sweep(t);if(reviewedSynthetic!==true||result?.schema!=='lte.result.v1'||result.mode!=='fixture-only'||result.status!=='complete'||result.externalCalls!==0||result.planDigest!==k[3]||result.fixtureDigest!==k[4])fail();const text=JSON.stringify(result),n=Buffer.byteLength(text);if(n>maxBytes||n>8192)fail();remove(id);while(entries.size>=maxEntries||bytes+n>maxBytes)remove(entries.keys().next().value);entries.set(id,{text,bytes:n,expires:t+ttlMs});bytes+=n;},get(k){const id=key(k);sweep(now());const e=entries.get(id);return e?JSON.parse(e.text):null;},clear(){entries.clear();bytes=0;},stats(){sweep(now());return {entries:entries.size,bytes};}});
}
// Regression decision on paired operator-reported measurements, not performance proof.
export function evaluateRegression({baseline,candidate,tolerancePercent=10,qualityPassed}={}){
 if(!num(baseline,0,1000000000)||!num(candidate,0,1000000000)||!num(tolerancePercent,0,100)||typeof qualityPassed!=='boolean')fail();
 return {schema:'lte.regression.v1',status:!qualityPassed?'QUALITY_FAIL':baseline===0?'UNMEASURED':candidate>baseline*(1+tolerancePercent/100)?'REGRESSION':'WITHIN_TOLERANCE',baseline,candidate,tolerancePercent,evidence:'operator-reported-not-independently-verified'};
}
