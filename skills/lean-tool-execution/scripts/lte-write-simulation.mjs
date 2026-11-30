// Pure write-review and replay state machine for synthetic tests. Never dispatches.
import {exactObject,fail} from './lte-json.mjs';
import {digest} from './lte-engine.mjs';
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const name=v=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(v);
export function previewWriteSimulation(intent){
 if(!exactObject(intent,['schema','connectorRevision','catalogRevision','schemaDigest','tool','destination','args','effect'])||intent.schema!=='lte.write-intent.v1'||![intent.connectorRevision,intent.catalogRevision,intent.schemaDigest].every(sha)||!name(intent.tool)||!name(intent.destination)||!intent.args||typeof intent.args!=='object'||Array.isArray(intent.args)||Buffer.byteLength(JSON.stringify(intent.args))>32768||intent.effect!=='non-destructive-write')fail('unsupported synthetic write intent');
 return {schema:'lte.write-preview.v1',intentDigest:digest(intent),tool:intent.tool,destination:intent.destination,mode:'simulation-only',authorizationGranted:false};
}
export function newSimulationJournal(){return new Map();}
export function beginWriteSimulation(journal,intent,review,{enabled=false,now=Date.now()}={}){
 if(!enabled||!(journal instanceof Map))fail('write simulation disabled');
 const preview=previewWriteSimulation(intent);
 if(!exactObject(review,['schema','approvalId','intentDigest','decision','expiresAt'])||review.schema!=='lte.write-review.v1'||!name(review.approvalId)||review.intentDigest!==preview.intentDigest||review.decision!=='approve-simulation'||!Number.isSafeInteger(now)||!Number.isSafeInteger(review.expiresAt)||review.expiresAt<=now||review.expiresAt>now+300000||journal.has(review.approvalId)||journal.size>=100)fail('invalid, expired or replayed simulation review');
 const entry={approvalId:review.approvalId,intentDigest:preview.intentDigest,status:'dispatching-simulation'};journal.set(review.approvalId,entry);return {...entry,mode:'simulation-only',externalCalls:0};
}
export function finishWriteSimulation(journal,approvalId,outcome){
 const entry=journal.get(approvalId);if(entry?.status!=='dispatching-simulation'||!['succeeded-simulation','unknown_effect'].includes(outcome))fail('invalid simulation transition');
 const next={...entry,status:outcome};journal.set(approvalId,next);return {...next,mode:'simulation-only',externalCalls:0};
}
export function recoverWriteSimulation(journal){for(const [id,entry] of journal)if(entry.status==='dispatching-simulation')journal.set(id,{...entry,status:'unknown_effect'});return [...journal.values()].map(x=>({...x,mode:'simulation-only',externalCalls:0}));}
