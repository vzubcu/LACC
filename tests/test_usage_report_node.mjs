import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { normalizeResponse } from '../skills/lean-context-memory/scripts/lacc-usage-providers.mjs';
import { captureUsage,loadUsageRuns,compareUsage } from '../skills/lean-context-memory/scripts/lacc-usage-report.mjs';
const stream=rows=>Readable.from(rows.map(x=>JSON.stringify(x)+'\n'));
const usage=(i=100,o=20,c=10)=>({input_tokens:i,cached_input_tokens:c,output_tokens:o,total_tokens:i+o});
const response=(id='1')=>({id,model:'pinned',object:'response',status:'completed',usage:{...usage(),input_tokens_details:{cached_tokens:10}}});
test('all four final formats normalize reported usage',()=>{
  const cases=[
    ['openai-responses',response(),100,20,10],
    ['openai-chat',{id:'1',model:'pinned',object:'chat.completion',choices:[{finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:20,total_tokens:120,prompt_tokens_details:{cached_tokens:10}}},100,20,10],
    ['anthropic',{id:'1',model:'pinned',type:'message',stop_reason:'end_turn',usage:{input_tokens:70,cache_read_input_tokens:10,cache_creation_input_tokens:20,output_tokens:20}},100,20,10],
    ['gemini',{responseId:'1',modelVersion:'pinned',candidates:[{finishReason:'STOP'}],usageMetadata:{promptTokenCount:90,toolUsePromptTokenCount:10,cachedContentTokenCount:10,candidatesTokenCount:15,thoughtsTokenCount:5,totalTokenCount:120}},100,20,10]
  ];
  for(const [format,row,i,o,c] of cases){const n=normalizeResponse(format,row);assert.equal(n.usage.input_tokens,i);assert.equal(n.usage.output_tokens,o);assert.equal(n.usage.cached_input_tokens,c);}
});
test('reject partial, inconsistent, unsafe or unknown provider data',()=>{
  for(const row of [{...response(),status:'in_progress'},{...response(),usage:{...response().usage,total_tokens:1}},{...response(),usage:{...response().usage,input_tokens:9007199254740992}}])assert.throws(()=>normalizeResponse('openai-responses',row));
  assert.throws(()=>normalizeResponse('unknown',response()));
});
test('provider capture deduplicates final identical usage but rejects conflict',async()=>{
  const out=await captureUsage('capture-api',stream([response(),response(),response('2')]),{model:'pinned',format:'openai-responses'});
  assert.equal(out.updates,2);assert.equal(out.counts.input_tokens,200);
  await assert.rejects(captureUsage('capture-api',stream([response(),{...response(),usage:{...usage(200,20),input_tokens_details:{cached_tokens:10}}}]),{model:'pinned',format:'openai-responses'}),/conflicting/);
});
test('Codex cumulative capture rejects missing deltas, resets and delegated work',async()=>{
  const event=(total,last)=>({type:'event_msg',payload:{type:'token_count',info:{total_token_usage:total,last_token_usage:last}}});
  const a=event(usage(),usage()),b=event(usage(200,40,20),usage());
  assert.equal((await captureUsage('capture-codex',stream([a,b]),{model:'pinned'})).updates,2);
  for(const rows of [[b],[a,event(usage(50,10,5),usage())],[{payload:{name:'spawn_agent'}}]])await assert.rejects(captureUsage('capture-codex',stream(rows),{model:'pinned'}));
});
test('Codex exec validates turn boundaries and rejects delegated work',async()=>{
  const start={type:'thread.started',thread_id:'t'},turn={type:'turn.started'},done={type:'turn.completed',usage:usage()};
  const out=await captureUsage('capture-codex-exec',stream([start,turn,done]),{model:'pinned'});
  assert.equal(out.usage_granularity,'turn');assert.equal(out.model_from_trace_verified,false);
  for(const rows of [[start,turn],[start,done],[start,turn,{type:'item.completed',item:{type:'agent_spawn'}},done]])await assert.rejects(captureUsage('capture-codex-exec',stream(rows),{model:'pinned'}));
});
const run=(u=usage(),more={})=>({task_id:'t',pair_id:'p',model:'pinned',fixture_commit:'abc',config_id:'cfg',cache_mode:'cold',trace_path:'trace.jsonl',source:'provider_usage',quality_passed:true,usage:{...u,peak_input_tokens:u.input_tokens},...more});
test('comparison gates percentages on quality and matching cohorts',async()=>{
  const left=await loadUsageRuns(stream([run()]));
  const right=await loadUsageRuns(stream([run(usage(50,10,5))]));
  assert.equal(compareUsage(left,right).savings_pct.total_tokens,50);
  const blocked=await loadUsageRuns(stream([run(usage(50,10,5),{quality_passed:false})]));
  assert.equal(compareUsage(left,blocked).savings_pct,null);
  const mismatch=await loadUsageRuns(stream([run(usage(),{model:'other'})]));
  assert.throws(()=>compareUsage(left,mismatch),/mixed model/);
});
test('cache-write costs are not priced with unsupported rates',async()=>{
  const left=await loadUsageRuns(stream([run({...usage(),cache_write_input_tokens:5})]));
  assert.throws(()=>compareUsage(left,left,[1,0.5,2]),/cache-write/);
});

test('zero token denominators remain null and cost can rise despite fewer tokens',async()=>{
  const zero=await loadUsageRuns(stream([run(usage(0,0,0))]));
  assert.equal(compareUsage(zero,zero).savings_pct.total_tokens,null);
  const baseline=await loadUsageRuns(stream([run(usage(1000,50,100))]));
  const optimized=await loadUsageRuns(stream([run(usage(700,250,100))]));
  const result=compareUsage(baseline,optimized,[2,0.2,8]);
  assert.ok(result.savings_pct.total_tokens>0);
  assert.ok(result.savings_pct.estimated_cost<0);
});
test('terminal incomplete and refusal responses count reported usage without double-counting reasoning',()=>{
  const incomplete={...response(),status:'incomplete',usage:{...response().usage,output_tokens_details:{reasoning_tokens:8}}};
  const actual=normalizeResponse('openai-responses',incomplete);
  assert.equal(actual.usage.output_tokens,20);assert.equal(actual.usage.total_tokens,120);
  const blocked={responseId:'blocked',modelVersion:'pinned',promptFeedback:{blockReason:'SAFETY'},usageMetadata:{promptTokenCount:10,totalTokenCount:10}};
  assert.equal(normalizeResponse('gemini',blocked).usage.total_tokens,10);
});
