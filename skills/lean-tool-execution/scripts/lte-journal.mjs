// Explicit local simulation journal; never dispatches or authorizes a real write.
// Trusted cooperative directory only; no hostile-filesystem or power-loss guarantee.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=()=>{throw Error('simulation journal unavailable or invalid transition');};
const name='.lte-simulation-journal';
function folder(root,create){
 const base=fs.realpathSync(root),dir=path.join(base,name);
 if(create){try{fs.mkdirSync(dir,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}}
 const s=fs.lstatSync(dir);if(!s.isDirectory()||s.isSymbolicLink()||fs.realpathSync(dir)!==dir||process.platform!=='win32'&&(s.mode&0o077)!==0)fail();return dir;
}
function read(file){const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.size>2048)fail();return JSON.parse(fs.readFileSync(file,'utf8'));}
function write(file,v){const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(v)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function locked(root,create,fn){const dir=folder(root,create),lock=path.join(dir,'.lock');fs.mkdirSync(lock,{mode:0o700});try{return fn(dir);}finally{fs.rmdirSync(lock);}}
const key=id=>createHash('sha256').update(id).digest('hex');
function inventory(dir){const ids=[];const h=fs.opendirSync(dir);try{let e;while((e=h.readSync())!==null){if(e.name==='.lock')continue;if(!e.isFile()||e.isSymbolicLink()||!/^([a-f0-9]{64})\.(begin|end)\.json$/.test(e.name)||ids.length>=200)fail();ids.push(e.name);}}finally{h.closeSync();}return ids;}
function state(dir,k){const files=inventory(dir),b=k+'.begin.json',e=k+'.end.json';if(!files.includes(b)){if(files.includes(e))fail();return null;}const start=read(path.join(dir,b));if(start.schema!=='lte.simulation-start.v1'||start.key!==k||!sha(start.intentDigest))fail();let status='pending-simulation';if(files.includes(e)){const end=read(path.join(dir,e));if(end.schema!=='lte.simulation-end.v1'||end.key!==k||end.intentDigest!==start.intentDigest||!['succeeded-simulation','unknown_effect'].includes(end.status))fail();status=end.status;}return {key:k,intentDigest:start.intentDigest,status,externalCalls:0};}
export function reserveSimulation(root,{approvalId,intentDigest,expiresAt,now=Date.now(),enabled=false}={}){
 if(enabled!==true||typeof approvalId!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(approvalId)||!sha(intentDigest)||!Number.isSafeInteger(now)||!Number.isSafeInteger(expiresAt)||expiresAt<=now||expiresAt-now>300000)fail();
 const k=key(approvalId);return locked(root,true,dir=>{if(state(dir,k)||inventory(dir).filter(n=>n.endsWith('.begin.json')).length>=100)fail();write(path.join(dir,k+'.begin.json'),{schema:'lte.simulation-start.v1',key:k,intentDigest});return state(dir,k);});
}
export function settleSimulation(root,k,outcome){if(!sha(k)||!['succeeded-simulation','unknown_effect'].includes(outcome))fail();return locked(root,false,dir=>{const v=state(dir,k);if(v?.status!=='pending-simulation')fail();write(path.join(dir,k+'.end.json'),{schema:'lte.simulation-end.v1',key:k,intentDigest:v.intentDigest,status:outcome});return state(dir,k);});}
export function recoverSimulation(root){return locked(root,false,dir=>{const files=inventory(dir);const ids=files.filter(n=>n.endsWith('.begin.json')).map(n=>n.slice(0,64));if(files.some(n=>!ids.includes(n.slice(0,64))))fail();return ids.sort().map(k=>{const v=state(dir,k);if(v.status==='pending-simulation'){write(path.join(dir,k+'.end.json'),{schema:'lte.simulation-end.v1',key:k,intentDigest:v.intentDigest,status:'unknown_effect'});return state(dir,k);}return v;});});}
