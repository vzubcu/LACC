// Optional bounded BM25F-style lexical candidate ranking; no trust verdicts.
export const RANK_LIMITS=Object.freeze({documents:5000,fieldBytes:65536,terms:2048,queryBytes:256});
const STOP=new Set('a an and are as at be by for from how in into is of on or the to what where with si sau din in la cu pe pentru care este'.split(' '));
const FIELDS=[['fact',3,0.75],['sources',1.5,0.5],['location',1,0.4]];
export function tokens(value){
  if(typeof value!=='string'||Buffer.byteLength(value)>RANK_LIMITS.fieldBytes)throw Error('ranking field exceeds budget');
  const text=value.normalize('NFC').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu,'$1 $2').replace(/([\p{Ll}\p{N}])(\p{Lu})/gu,'$1 $2');
  const terms=(text.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]).filter(t=>t.length>1&&!STOP.has(t));
  if(terms.length>RANK_LIMITS.terms)throw Error('ranking term budget exceeded');
  return terms;
}
function frequencies(terms){const result=new Map();for(const term of terms)result.set(term,(result.get(term)??0)+1);return result;}
export function bm25Scores(query,rows){
  if(typeof query!=='string'||Buffer.byteLength(query)>RANK_LIMITS.queryBytes)throw Error('ranking query exceeds budget');
  if(!Array.isArray(rows)||rows.length>RANK_LIMITS.documents)return {scores:null,reason:'document-budget'};
  const q=[...new Set(tokens(query))];if(!q.length)return {scores:rows.map(()=>0),reason:null};
  const docs=[],lengths=FIELDS.map(()=>0),df=new Map(q.map(t=>[t,0]));
  try{
    for(const row of rows){
      const fields=FIELDS.map(([name],i)=>{
        const value=name==='sources'?row.sources.join(' '):row[name];
        const terms=tokens(value),freq=frequencies(terms);
        lengths[i]+=terms.length;return {length:terms.length,freq};
      });
      for(const term of q)if(fields.some(field=>field.freq.has(term)))df.set(term,df.get(term)+1);
      docs.push(fields);
    }
  }catch(error){
    if(/ranking (field|term) .*budget/.test(error.message))return {scores:null,reason:'field-budget'};
    throw error;
  }
  const n=docs.length,k1=1.2;
  const averages=lengths.map(x=>n?x/n||1:1);
  const idf=new Map(q.map(t=>[t,Math.log(1+(n-df.get(t)+0.5)/(df.get(t)+0.5))]));
  return {scores:docs.map(fields=>{
    let score=0;
    for(const term of q){
      let tf=0;
      for(let i=0;i<fields.length;i++){
        const [,weight,b]=FIELDS[i],field=fields[i];
        tf+=weight*(field.freq.get(term)??0)/(1-b+b*field.length/averages[i]);
      }
      if(tf)score+=idf.get(term)*(tf*(k1+1))/(tf+k1);
    }
    return Math.round(score*1e6)/1e6;
  }),reason:null};
}
