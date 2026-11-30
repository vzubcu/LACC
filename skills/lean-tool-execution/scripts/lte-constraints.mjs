// Bounded deterministic JSON Schema constraints; no regex or external references.
const integer=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const numeric=v=>typeof v==='number'&&Number.isFinite(v);
const own=(o,k)=>Object.hasOwn(o,k);
export function constraintKeys(type){
 return type==='string'?['minLength','maxLength']:type==='array'?['minItems','maxItems']:type==='object'?['minProperties','maxProperties']:['integer','number'].includes(type)?['minimum','maximum','exclusiveMinimum','exclusiveMaximum']:[];
}
export function validateConstraints(s){
 for(const key of constraintKeys(s.type))if(own(s,key)){
  const v=s[key];if(['integer','number'].includes(s.type)?!numeric(v):!integer(v,s.type==='string'?1048576:s.type==='array'?10000:128))throw Error('invalid schema constraint');
 }
 for(const [lo,hi] of [['minLength','maxLength'],['minItems','maxItems'],['minProperties','maxProperties'],['minimum','maximum'],['exclusiveMinimum','exclusiveMaximum']])if(own(s,lo)&&own(s,hi)&&s[lo]>s[hi])throw Error('inconsistent schema constraints');
}
export function matchesConstraints(s,v){
 const within=(n,lo,hi)=>(!own(s,lo)||n>=s[lo])&&(!own(s,hi)||n<=s[hi]);
 switch(s.type){
 case 'string':return within([...v].length,'minLength','maxLength');
 case 'array':return within(v.length,'minItems','maxItems');
 case 'object':return within(Object.keys(v).length,'minProperties','maxProperties');
 case 'number':case 'integer':return within(v,'minimum','maximum')&&(!own(s,'exclusiveMinimum')||v>s.exclusiveMinimum)&&(!own(s,'exclusiveMaximum')||v<s.exclusiveMaximum);
 default:return true;
 }
}
