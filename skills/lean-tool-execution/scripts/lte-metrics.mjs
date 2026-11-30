// Four-arm paired, operator-reported metrics. No estimates from bytes.
import {exactObject,fail} from './lte-json.mjs';
const arms=['baseline','memory','lte','both'];
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.-]{1,96}$/.test(v);
const count=v=>v===null||Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
const keys=['pair','arm','session','model','fixture','config','cohort','quality','inputTokens','outputTokens','cachedInputTokens','modelRequests','mcpCalls','elapsedMs'];
const metrics=['inputTokens','outputTokens','cachedInputTokens','modelRequests','mcpCalls','elapsedMs'];
const median=a=>{const s=[...a].sort((x,y)=>x-y),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
export function compareMetrics(data){
 if(!exactObject(data,['schema','source','rows'])||data.schema!=='lte.metrics.v1'||data.source!=='operator-reported-host-usage'||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>400)fail('invalid metrics input');
 const groups=new Map(),sessions=new Set();
 for(const r of data.rows){if(!exactObject(r,keys)||!arms.includes(r.arm)||!['cold','warm'].includes(r.cohort)||!['pass','fail','unverified'].includes(r.quality)||!['pair','session','model','fixture','config'].every(k=>id(r[k]))||metrics.some(k=>!count(r[k]))||sessions.has(r.session)||r.cachedInputTokens!==null&&r.inputTokens!==null&&r.cachedInputTokens>r.inputTokens)fail('invalid or reused session metrics');sessions.add(r.session);if(!groups.has(r.pair))groups.set(r.pair,new Map());const g=groups.get(r.pair);if(g.has(r.arm))fail('duplicate arm');g.set(r.arm,r);}
 const cohorts=new Map();
 for(const g of groups.values()){
  if(g.size!==4)fail('missing comparison arm');const base=g.get('baseline');
  for(const r of g.values())if(['model','fixture','config','cohort'].some(k=>r[k]!==base[k]))fail('unmatched pair configuration');
  const key=JSON.stringify([base.model,base.config,base.cohort]);if(!cohorts.has(key))cohorts.set(key,[]);cohorts.get(key).push(g);
 }
 if(cohorts.size>4)fail('compare at most four model/config/cohort groups');
 const results=[];
 for(const [key,pairs] of cohorts){const [model,config,cohort]=JSON.parse(key),quality=pairs.every(g=>[...g.values()].every(r=>r.quality==='pass'));const comparisons={};
  for(const arm of arms.slice(1)){const out={};for(const k of metrics){const valid=quality&&pairs.every(g=>g.get('baseline')[k]!==null&&g.get(arm)[k]!==null&&g.get('baseline')[k]>0);out[k]=valid?Math.round(median(pairs.map(g=>100*(g.get('baseline')[k]-g.get(arm)[k])/g.get('baseline')[k]))*100)/100:null;}comparisons[arm]=out;}
  results.push({model,config,cohort,pairs:pairs.length,quality:quality?'operator-reported-pass':'unverified-or-failed',medianPairedReductionPercent:comparisons});
 }
 return {schema:'lte.metrics-comparison.v1',status:'operator-reported-only',results,tokenSavings:'NOT_INDEPENDENTLY_VERIFIED',cost:'NOT_MEASURED',note:'Positive reductions mean lower measured values; null means missing/zero baseline or failed quality. Cold/warm and model/config cohorts separated. No inference from bytes.'};
}
