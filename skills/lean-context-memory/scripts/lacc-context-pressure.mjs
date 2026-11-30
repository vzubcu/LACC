// UR-4 candidate: advisory context pressure, no host mutation or API calls.
import { explicitInput,jsonlRecords } from './lacc-jsonl.mjs';
const object=v=>v!==null && typeof v==='object' && !Array.isArray(v);
function count(label,value) {
  if(!Number.isSafeInteger(value)||value<0) throw Error(label+' must be a non-negative safe integer');
  return value;
}
function numberArg(label,value,integer=false) {
  if(typeof value!=='string'||!(integer?/^[+-]?\d+$/:/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/).test(value))
    throw Error('invalid '+label);
  return integer?count(label,Number(value)):Number(value);
}
export async function latestUsage(stream) {
  let latest=null;
  for await(const row of jsonlRecords(stream)) {
    if(!object(row)) throw Error('record must be an object');
    const p=row.payload;
    if(row.type!=='event_msg'||!object(p)||p.type!=='token_count'||!object(p.info)||!object(p.info.last_token_usage)) continue;
    const last=p.info.last_token_usage;
    const field=Object.hasOwn(last,'total_tokens')?'total_tokens':Object.hasOwn(last,'input_tokens')?'input_tokens':null;
    if(!field) continue;
    const used=count('last_token_usage.'+field,last[field]);
    const window=p.info.model_context_window==null?null:count('model_context_window',p.info.model_context_window);
    if(window===0) throw Error('model_context_window must be greater than zero');
    latest={used,window,metric:field==='total_tokens'?'active_context_tokens':'request_input_proxy'};
  }
  if(!latest) throw Error('no usable Codex token_count event with last_token_usage metrics');
  return latest;
}
export function pressureReport({used,window,metric,source,checkpoint=70,compact=80,urgent=90}) {
  count('used tokens',used); count('context-window',window);
  if(!window) throw Error('context-window is required when the host does not report it');
  if(!(0<checkpoint&&checkpoint<compact&&compact<urgent&&urgent<=100))
    throw Error('thresholds must satisfy 0 < checkpoint-at < compact-at < urgent-at <= 100');
  const pct=used*100/window;
  const [status,action]=pct>=urgent?['urgent','Refresh ACTIVE_STATE and use host-native compact before substantial new exploration.']:
    pct>=compact?['compact_recommended','Refresh ACTIVE_STATE, then consider the host-native compact.']:
    pct>=checkpoint?['checkpoint','Refresh ACTIVE_STATE before starting more substantial work.']:
    ['normal','Continue normally; update ACTIVE_STATE at natural task boundaries.'];
  return {status,source,metric,used_tokens:used,context_window_tokens:window,pressure_pct:Number(pct.toFixed(2)),
    thresholds_pct:{checkpoint,compact_recommended:compact,urgent},auto_compact:false,action,
    note:metric==='active_context_tokens'?'Host-reported active context is an observation, not a guarantee of remaining usable space.':'Request input is a rough proxy, not an active-context reading.',
    ...(used>window?{warning:'observed tokens exceed reported capacity; verify model and trace'}:{})};
}
export async function contextPressure(args,{stdin=process.stdin,stdout=process.stdout,stderr=process.stderr}={}) {
  try {
    const values=new Map();
    const flags=new Set(['--used-context-tokens','--input-tokens','--codex-trace','--context-window','--checkpoint-at','--compact-at','--urgent-at','--json']);
    for(let i=0;i<args.length;i++) {
      const flag=args[i];
      if(!flags.has(flag)||values.has(flag)) throw Error('unknown or duplicate option');
      if(flag==='--json') { values.set(flag,true); continue; }
      const value=args[++i];
      if(value===undefined||value.startsWith('--')) throw Error('missing option value');
      values.set(flag,value);
    }
    const inputs=['--used-context-tokens','--input-tokens','--codex-trace'].filter(x=>values.has(x));
    if(inputs.length!==1) throw Error('supply exactly one context measurement input');
    const selected=inputs[0];
    const explicitWindow=values.has('--context-window')?numberArg('context-window',values.get('--context-window'),true):null;
    const thresholds={};
    for(const [flag,key] of [['--checkpoint-at','checkpoint'],['--compact-at','compact'],['--urgent-at','urgent']])
      if(values.has(flag)) thresholds[key]=numberArg(flag,values.get(flag));
    let usage,source;
    if(selected==='--codex-trace') {
      usage=await latestUsage(explicitInput(values.get(selected),stdin)); source='codex_trace';
    } else {
      usage={used:numberArg(selected,values.get(selected),true),window:null,metric:selected==='--used-context-tokens'?'active_context_tokens':'request_input_proxy'};
      source='explicit';
    }
    if(usage.window!==null&&explicitWindow!==null&&usage.window!==explicitWindow)
      throw Error('explicit context window disagrees with the latest trace event');
    const window=usage.window??explicitWindow;
    if(window===null||window===0) throw Error('context-window is required when the host does not report it');
    const result=pressureReport({...usage,window,source,...thresholds});
    if(values.has('--json')) stdout.write(JSON.stringify(result,null,2)+'\n');
    else stdout.write(result.status.toUpperCase()+': '+result.used_tokens+'/'+window+' '+result.metric+' ('+(usage.used*100/window).toFixed(2)+'%)\nAction: '+result.action+'\n'+result.note+'\n'+(result.warning?'Warning: '+result.warning+'\n':'')+'Advisory only: no host compact command was invoked.\n');
    return 0;
  } catch(error) {
    // Avoid echoing private filenames from OS error messages.
    stderr.write('ERROR: '+(error.code?'input I/O failed ('+error.code+')':error.message)+'\n');
    return 2;
  }
}
