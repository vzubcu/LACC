// Explicit final provider responses, without SDKs or network calls.
export const FORMATS=['openai-responses','openai-chat','anthropic','gemini'];
export function object(value,label='record') {
  if(!value||typeof value!=='object'||Array.isArray(value)) throw Error('missing or invalid '+label);
  return value;
}
export function count(value,label='token count') {
  if(!Number.isSafeInteger(value)||value<0) throw Error(label+' must be a reported non-negative safe integer');
  return value;
}
export function add(a,b) {return count(a+b,'aggregate token count');}
const number=(o,k,d)=>count(Object.hasOwn(o,k)?o[k]:d,k);
const terminal=v=>typeof v==='string'&&v.length>0&&!v.endsWith('_UNSPECIFIED');
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function normalizeResponse(format,response) {
  object(response,'response');
  if(!FORMATS.includes(format)) throw Error('unsupported provider format');
  const r=response,gemini=format==='gemini';
  let final=false;
  if(format==='openai-responses') final=r.object==='response'&&['completed','incomplete','failed','cancelled'].includes(r.status);
  if(format==='openai-chat') final=r.object==='chat.completion'&&Array.isArray(r.choices)&&r.choices.length>0&&r.choices.every(x=>obj(x)&&terminal(x.finish_reason));
  if(format==='anthropic') final=r.type==='message'&&terminal(r.stop_reason);
  if(gemini) final=Array.isArray(r.candidates)&&r.candidates.length>0?r.candidates.every(x=>obj(x)&&terminal(x.finishReason)):
    (r.candidates==null||Array.isArray(r.candidates)&&!r.candidates.length)&&obj(r.promptFeedback)&&terminal(r.promptFeedback.blockReason);
  if(!final) throw Error('partial/streaming response or missing terminal metadata; export final usage');
  const id=gemini?r.responseId:r.id,model=gemini?r.modelVersion:r.model;
  if(typeof id!=='string'||!id||typeof model!=='string'||!model) throw Error('final responses require a stable response id and reported model version');
  const raw=object(gemini?r.usageMetadata:r.usage,'final response usage');
  let input,output,cached,writes=0,total;
  if(format==='openai-responses'){
    input=number(raw,'input_tokens');output=number(raw,'output_tokens');
    const details=object(raw.input_tokens_details,'input token details');
    cached=number(details,'cached_tokens');writes=number(details,'cache_write_tokens',0);total=number(raw,'total_tokens');
  }else if(format==='openai-chat'){
    input=number(raw,'prompt_tokens');output=number(raw,'completion_tokens');
    cached=number(object(raw.prompt_tokens_details,'prompt token details'),'cached_tokens');total=number(raw,'total_tokens');
  }else if(format==='anthropic'){
    cached=number(raw,'cache_read_input_tokens',0);writes=number(raw,'cache_creation_input_tokens',0);
    input=add(add(number(raw,'input_tokens'),cached),writes);output=number(raw,'output_tokens');total=add(input,output);
  }else{
    input=add(number(raw,'promptTokenCount'),number(raw,'toolUsePromptTokenCount',0));cached=number(raw,'cachedContentTokenCount',0);
    output=add(number(raw,'candidatesTokenCount',0),number(raw,'thoughtsTokenCount',0));total=number(raw,'totalTokenCount');
  }
  if(total!==add(input,output)||cached>input||writes>input-cached) throw Error('inconsistent reported token totals');
  return {id,model,usage:{input_tokens:input,cached_input_tokens:cached,cache_write_input_tokens:writes,output_tokens:output,total_tokens:total}};
}
