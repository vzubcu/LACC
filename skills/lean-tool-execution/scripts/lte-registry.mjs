// Explicit local fixture receipt registry. No plan bodies, tool arguments or secrets.
import fs from 'node:fs';
import path from 'node:path';
import {validateReceipt,verifyWorkflow} from './lte-workflows.mjs';
import {fail,LteError,readLocalJson} from './lte-json.mjs';
const NAME='.lte-workflows',MAX_FILES=100;
function directory(root,create){
 try{
  const base=fs.realpathSync(root),dir=path.join(base,NAME);
  if(create){try{fs.mkdirSync(dir,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}}
  let st;try{st=fs.lstatSync(dir);}catch(e){if(e.code==='ENOENT'&&!create)return {base,dir,missing:true};throw e;}
  if(!st.isDirectory()||st.isSymbolicLink()||fs.realpathSync(dir)!==dir||process.platform!=='win32'&&(st.mode&0o077)!==0)fail('registry must be a private real directory');
  return {base,dir,missing:false};
 }catch(e){if(e instanceof LteError)throw e;fail('registry unavailable');}
}
function entries(root,create){
 const state=directory(root,create);if(state.missing)return {...state,files:[]};
 const files=[],dir=fs.opendirSync(state.dir);try{let entry;while((entry=dir.readSync())!==null){if(files.length>=MAX_FILES||!entry.isFile()||entry.isSymbolicLink()||!/^[a-f0-9]{64}\.json$/.test(entry.name))fail('invalid registry inventory');files.push(entry.name);}}finally{dir.closeSync();}
 return {...state,files:files.sort()};
}
function readReceipt(state,name){
 const receipt=readLocalJson(state.base,path.join(NAME,name),4096,200);
 validateReceipt(receipt);if(name!==receipt.receiptDigest+'.json'||receipt.decision!=='accept-fixture')fail('invalid stored receipt');return receipt;
}
export function storeWorkflow(root,compiled,receipt,expect){
 verifyWorkflow(compiled,receipt);if(expect!==receipt.receiptDigest)fail('exact receipt digest required');
 const state=entries(root,true),name=receipt.receiptDigest+'.json',file=path.join(state.dir,name);
 if(state.files.includes(name)){readReceipt(state,name);return {schema:'lte.registry-store.v1',status:'already-stored',receiptDigest:receipt.receiptDigest,authorizationGranted:false};}
 if(state.files.length>=MAX_FILES)fail('registry full');
 const text=JSON.stringify(receipt)+'\n';let fd;
 try{fd=fs.openSync(file,'wx',0o600);fs.writeFileSync(fd,text,'utf8');fs.fsyncSync(fd);}
 catch{fail('registry write unavailable; inspect any incomplete record before retry');}
 finally{if(fd!==undefined)fs.closeSync(fd);}
 return {schema:'lte.registry-store.v1',status:'stored',receiptDigest:receipt.receiptDigest,authorizationGranted:false};
}
export function listWorkflows(root){
 const state=entries(root,false),receipts=state.files.map(n=>readReceipt(state,n));
 const result={schema:'lte.registry-list.v1',total:receipts.length,returned:0,omitted:receipts.length,entries:[],authorizationGranted:false,note:'Local fixture receipts only; integrity is not authenticated review.'};
 for(const r of receipts.slice(0,20)){const row={name:r.name,planDigest:r.planDigest,catalogRevision:r.catalogRevision,receiptDigest:r.receiptDigest};result.entries.push(row);result.returned++;result.omitted--;if(Buffer.byteLength(JSON.stringify(result,null,2)+'\n')>8192){result.entries.pop();result.returned--;result.omitted++;break;}}
 return result;
}
