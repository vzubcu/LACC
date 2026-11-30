// Deterministic, demand-driven fixture graph. No live transport or arbitrary code.
const scalar=v=>v===null||['boolean','string'].includes(typeof v)||typeof v==='number'&&Number.isFinite(v);
const size=v=>Buffer.byteLength(JSON.stringify(v));
export function fixtureDependencies(s){
 if(s.op==='call'||s.op==='callBatch')return [];
 if(s.op==='callFrom')return Object.values(s.bindings);
 if(s.op==='choose')return [s.condition,s.whenTrue,s.whenFalse];
 if(s.op==='join')return [s.left,s.right];
 return [s.input];
}
export function executeFixtureGraph(ordered,output,{check,read,call,transform,account,limits,fail}){
 const steps=new Map(ordered.map(s=>[s.id,s])),values=new Map(),active=new Set();
 function resolve(ref){visit(ref.step);return read(values,ref);}
 function visit(id){
  if(values.has(id))return;
  if(active.has(id)||!steps.has(id))fail('cycle or missing dependency');
  check();active.add(id);const s=steps.get(id);let value;
  if(s.op==='call')value=call(s,s.args);
  else if(s.op==='callFrom'){
   const args={...s.args};for(const [field,ref] of Object.entries(s.bindings)){const v=resolve(ref);if(!scalar(v))fail('dynamic argument requires scalar');args[field]=v;}
   value=call(s,args);
  }else if(s.op==='callBatch'){
   value=[];let bytes=2;
   for(const args of s.argsList){check();const v=call(s,args);bytes+=size(v)+1;if(value.length>=limits.maxRows||bytes>limits.maxValueBytes)fail('batch result budget');value.push(v);}
  }else if(s.op==='choose'){
   const v=resolve(s.condition);if(!scalar(v))fail('condition requires scalar');value=resolve(Object.is(v,s.equals)?s.whenTrue:s.whenFalse);
  }else{
   for(const ref of fixtureDependencies(s))resolve(ref);
   value=transform(s,values);
  }
  account(value);values.set(id,value);active.delete(id);check();
 }
 return resolve(output);
}
// Optional strict string disclosure. Numeric/aggregate inference is not prevented.
export function validateStringAllowlist(output){
 const a=output.stringAllowlist;if(a===undefined)return true;
 return a!==null&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length<=32&&Object.entries(a).every(([k,v])=>output.fields.includes(k)&&!output.masked.includes(k)&&Array.isArray(v)&&v.length<=64&&new Set(v).size===v.length&&v.every(x=>typeof x==='string'&&Buffer.byteLength(x)<=256));
}
export function permitsString(output,key,value){
 if(typeof value!=='string'||output.stringAllowlist===undefined)return true;
 return Object.hasOwn(output.stringAllowlist,key)&&output.stringAllowlist[key].includes(value);
}
