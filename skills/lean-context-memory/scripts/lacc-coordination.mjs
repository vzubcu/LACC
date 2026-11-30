import fs from 'node:fs';
import { createHash,randomUUID } from 'node:crypto';
import { git,gitText,localPath,privateStore,emitLimited } from './lacc-core.mjs';
const STORE='memory/coordination', NAME=/^[a-z0-9][a-z0-9_-]{0,63}$/, REV=/^[a-f0-9]{40}$/, DIGEST=/^[a-f0-9]{64}$/;
function name(v){if(!NAME.test(v??''))throw Error('invalid task/actor');return v;}
function hash(v){return createHash('sha256').update(JSON.stringify(v)).digest('hex');}
function head(root){const r=git(root,['rev-parse','--verify','HEAD']);const h=r.ok?gitText(r):'';if(!REV.test(h))throw Error('Git HEAD unavailable');return h;}
function state(root,task){
 const file=localPath(root,STORE+'/'+task+'.json');
 if(!fs.existsSync(file))return null;
 const st=fs.statSync(file);if(!st.isFile()||st.size>4096)throw Error('invalid coordination record');
 const raw=fs.readFileSync(file);if(raw.length>4096)throw Error('oversized coordination record');
 const r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 const {digest,...base}=r;
 if(r.schema!=='lacc.coordination.v1'||r.task!==task||!NAME.test(r.actor??'')||!REV.test(r.revision??'')||!['claimed','released'].includes(r.status)||!DIGEST.test(digest??'')||hash(base)!==digest||typeof r.nonce!=='string'||!/^[a-f0-9-]{36}$/.test(r.nonce)||Object.keys(base).length!==6)throw Error('altered coordination record');
 return r;
}
function response(value,maxBytes,code=0){return {text:emitLimited({...value,advisory_only:true,canonical_mutated:false},maxBytes),code};}
export function coordinate(root,command,{task,actor,expectedHead,expect,maxBytes=8192}={}){
 task=name(task);const current=head(root);
 const lockRelative=STORE+'/'+task+'.lock',fileRelative=STORE+'/'+task+'.json';
 if(command==='coordination-status'){
   const record=state(root,task),locked=fs.existsSync(localPath(root,lockRelative));
   const stale=!!record&&record.status==='claimed'&&record.revision!==current;
   return response({status:locked?'busy':stale?'stale-head':record?.status??'unclaimed',record,current_head:current,locked},maxBytes,locked||stale?1:0);
 }
 if(!['coordination-claim','coordination-release'].includes(command))throw Error('unsupported coordination command');
 actor=name(actor);if(expectedHead!==current)throw Error('supply current --expect-head');
 const tracked=git(root,['ls-files','-z','--',STORE]);
 if(!tracked.ok||tracked.stdout.toString('utf8').split('\0').some(x=>x&&x!==STORE+'/.gitignore'))throw Error('coordination store tracked or Git unavailable');
 privateStore(root,STORE);
 const lock=localPath(root,lockRelative);
 try{fs.mkdirSync(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')return response({status:'busy',task},maxBytes,1);throw e;}
 let tmp;
 try{
   if(head(root)!==current)throw Error('HEAD changed');
   const old=state(root,task);
   if(command==='coordination-claim'&&old?.status==='claimed'){
      const same=old.actor===actor&&old.revision===current;
      return response({status:same?'existing':'conflict',record:old,current_head:current},maxBytes,same?0:1);
   }
   if(command==='coordination-release'&&(old?.status!=='claimed'||old.actor!==actor||old.digest!==expect))return response({status:'conflict',record:old},maxBytes,1);
   const base={schema:'lacc.coordination.v1',task,actor,revision:current,status:command==='coordination-claim'?'claimed':'released',nonce:randomUUID()};
   const record={...base,digest:hash(base)};
   const result=response({status:record.status,record},maxBytes);
   tmp=localPath(root,STORE+'/'+task+'.'+randomUUID()+'.tmp');
   fs.writeFileSync(tmp,JSON.stringify(record)+'\n',{flag:'wx',mode:0o600});
   if(head(root)!==current)throw Error('HEAD changed');
   fs.renameSync(tmp,localPath(root,fileRelative));tmp=undefined;
   return result;
 }finally{if(tmp)fs.rmSync(tmp,{force:true});fs.rmdirSync(lock);}
}
