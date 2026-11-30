// Portable review receipts. This is not a permission, signature or durable journal.
import {digest,previewPlan} from './lte-engine.mjs';
import {exactObject,fail} from './lte-json.mjs';
const nameOk=v=>typeof v==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(v);
export function proposeWorkflow(compiled,name){
 if(!nameOk(name))fail('invalid workflow name');
 const p=previewPlan(compiled);
 return {schema:'lte.workflow-proposal.v1',name,planDigest:p.planDigest,catalogRevision:p.catalogRevision,plannedCalls:p.plannedCalls,steps:p.steps,authorizationGranted:false,persisted:false};
}
export function reviewWorkflow(compiled,name,expect,decision){
 const p=proposeWorkflow(compiled,name);
 if(expect!==p.planDigest||!['accept-fixture','reject'].includes(decision))fail('review digest or decision invalid');
 const body={schema:'lte.workflow-review.v1',name,planDigest:p.planDigest,catalogRevision:p.catalogRevision,decision};
 return {...body,receiptDigest:digest(body),authorizationGranted:false};
}
export function validateReceipt(receipt){
 if(!exactObject(receipt,['schema','name','planDigest','catalogRevision','decision','receiptDigest','authorizationGranted'])||receipt.authorizationGranted!==false||receipt.schema!=='lte.workflow-review.v1'||!nameOk(receipt.name)||!['accept-fixture','reject'].includes(receipt.decision)||![receipt.planDigest,receipt.catalogRevision,receipt.receiptDigest].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))fail('invalid workflow receipt');
 const {receiptDigest,authorizationGranted,...body}=receipt;if(digest(body)!==receiptDigest)fail('invalid workflow receipt digest');return receipt;
}
export function verifyWorkflow(compiled,receipt){
 validateReceipt(receipt);
 const expected=reviewWorkflow(compiled,receipt.name,receipt.planDigest,receipt.decision);
 if(receipt.receiptDigest!==expected.receiptDigest||receipt.catalogRevision!==expected.catalogRevision||receipt.decision!=='accept-fixture')fail('workflow review rejected or stale');
 return {schema:'lte.workflow-verification.v1',name:receipt.name,planDigest:receipt.planDigest,status:'matching-fixture-receipt',authorizationGranted:false,note:'Receipt integrity only; not authenticated review or live tool permission.'};
}
