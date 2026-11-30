#!/usr/bin/env node
import { capabilities, route } from './lte-capabilities.mjs';
import { LteError, fail, readLocalJson } from './lte-json.mjs';
import { loadCatalog, catalogSummary, searchTools, describeTool } from './lte-catalog.mjs';
import {compilePlan,previewPlan,runFixture} from './lte-engine.mjs';
import {proposeWorkflow,reviewWorkflow,verifyWorkflow} from './lte-workflows.mjs';
import {inspectMemory,selectMemoryContext} from './lte-memory.mjs';
import {compareMetrics} from './lte-metrics.mjs';
import {demo} from './lte-demo.mjs';
import {storeWorkflow,listWorkflows} from './lte-registry.mjs';
import {adviseExecution,evaluateRegression} from './lte-optimization.mjs';
const HELP = 'Lean Tool Execution — LTE offline engine\nUsage:\n  node lte.mjs capabilities [--json] [--host-manifest FILE]\n  node lte.mjs route --tool-count N --result-bytes N [--json] [--host-manifest FILE]\n  node lte.mjs catalog import --file FILE\n  node lte.mjs tools search --catalog FILE --query TEXT [--detail name|description] [--limit N] [--expect-revision SHA256]\n  node lte.mjs tools describe --catalog FILE --id ID --expect-revision SHA256\n  node lte.mjs plan validate|preview --file FILE --catalog FILE --policy FILE\n  node lte.mjs run --plan FILE --catalog FILE --policy FILE --fixture FILE --expect DIGEST\n  node lte.mjs workflow propose|review|verify --file PLAN --catalog FILE --policy FILE [options]\n  node lte.mjs memory inspect|context --contract FILE --context FILE [--max-bytes N]\n  node lte.mjs workflow store --file PLAN --catalog FILE --policy FILE --receipt FILE --expect RECEIPT_DIGEST\n  node lte.mjs workflow list\n  node lte.mjs demo\n  node lte.mjs metrics compare --file FILE\n  node lte.mjs metrics regression --file FILE\n  node lte.mjs adaptive --file FILE\nNo live MCP execution, network, external writes or arbitrary code. Workflow store is an explicit local write.\n';
function main(argv) {
  if (!argv.length || argv.length === 1 && ['--help','-h'].includes(argv[0])) { process.stdout.write(HELP); return; }
  if (Number(process.versions.node.split('.')[0]) < 22) fail('Node 22+ required');
  let [command,...args] = argv;
  if (['catalog','tools','plan','workflow','memory','metrics'].includes(command)) command+=' '+args.shift();
  const definitions={capabilities:['--host-manifest'],route:['--host-manifest','--tool-count','--result-bytes'],'catalog import':['--file'],'tools search':['--catalog','--query','--detail','--limit','--expect-revision'],'tools describe':['--catalog','--id','--expect-revision'],'plan validate':['--file','--catalog','--policy'],'plan preview':['--file','--catalog','--policy'],run:['--plan','--catalog','--policy','--fixture','--expect','--receipt'],'workflow propose':['--file','--catalog','--policy','--name'],'workflow review':['--file','--catalog','--policy','--name','--expect','--decision'],'workflow verify':['--file','--catalog','--policy','--receipt'],'memory inspect':['--contract','--context'],'memory context':['--contract','--context','--max-bytes'],'metrics compare':['--file'],'metrics regression':['--file'],adaptive:['--file'],demo:[],'workflow list':[],'workflow store':['--file','--catalog','--policy','--receipt','--expect']};
  if (!Object.hasOwn(definitions,command)) fail('unsupported command; see --help');
  const options = new Map();
  const allowed = new Set(['--json',...definitions[command]]);
  for (let i=0;i<args.length;i++) {
    const key=args[i];
    if (!allowed.has(key) || options.has(key)) fail('invalid or duplicate option');
    if (key==='--json') options.set(key,true);
    else { const value=args[++i]; if (!value || value.startsWith('--')) fail('missing option value'); options.set(key,value); }
  }
  const declaration=options.has('--host-manifest')?readLocalJson(process.cwd(),options.get('--host-manifest')):null;
  if (options.has('--host-manifest') && declaration === null) fail('invalid host declaration');
  const number = key => { const value=options.get(key); if(typeof value!=='string'||!/^\d{1,10}$/.test(value)) fail('invalid workload estimate'); return Number(value); };
  let result;
  if(command==='capabilities') result=capabilities(declaration);
  else if(command==='route') result=route({toolCount:number('--tool-count'),resultBytes:number('--result-bytes'),declaration});
  else if(command==='demo') result=demo();
  else if(command==='workflow list') result=listWorkflows(process.cwd());
  else if(command==='memory inspect'||command==='memory context'){const contract=readLocalJson(process.cwd(),options.get('--contract'),8192),context=readLocalJson(process.cwd(),options.get('--context'),8192);result=command==='memory inspect'?inspectMemory(contract,context):selectMemoryContext(contract,context,options.has('--max-bytes')?number('--max-bytes'):4096);}
  else if(command==='adaptive') result=adviseExecution(readLocalJson(process.cwd(),options.get('--file')));
  else if(command==='metrics regression') result=evaluateRegression(readLocalJson(process.cwd(),options.get('--file')));
  else if(command==='metrics compare') result=compareMetrics(readLocalJson(process.cwd(),options.get('--file'),262144,30000));
  else if(command.startsWith('plan ')||command.startsWith('workflow ')||command==='run') {
    const root=process.cwd(),catalog=loadCatalog(root,options.get('--catalog'));
    const compiled=compilePlan(readLocalJson(root,options.get(command==='run'?'--plan':'--file'),262144,30000),catalog,readLocalJson(root,options.get('--policy')));
    if(command==='run') {if(options.has('--receipt'))verifyWorkflow(compiled,readLocalJson(root,options.get('--receipt')));result=runFixture(compiled,readLocalJson(root,options.get('--fixture'),2097152,200000),options.get('--expect'));}
    else if(command==='workflow propose') result=proposeWorkflow(compiled,options.get('--name'));
    else if(command==='workflow review') result=reviewWorkflow(compiled,options.get('--name'),options.get('--expect'),options.get('--decision'));
    else if(command==='workflow store') result=storeWorkflow(root,compiled,readLocalJson(root,options.get('--receipt')),options.get('--expect'));
    else if(command==='workflow verify') result=verifyWorkflow(compiled,readLocalJson(root,options.get('--receipt')));
    else result=previewPlan(compiled);
  } else {
    const catalog=loadCatalog(process.cwd(),options.get(command==='catalog import'?'--file':'--catalog'));
    if(command==='catalog import') result=catalogSummary(catalog);
    else if(command==='tools search') result=searchTools(catalog,{query:options.get('--query'),detail:options.get('--detail'),limit:options.has('--limit')?number('--limit'):10,expected:options.get('--expect-revision')});
    else result=describeTool(catalog,{id:options.get('--id'),expected:options.get('--expect-revision')});
  }
  const text=JSON.stringify(result,null,command==='run'?0:2)+'\n';
  if (Buffer.byteLength(text)>8192) fail('output byte limit');
  process.stdout.write(text);
  if(['run','demo'].includes(command) && result.status!=='complete') process.exitCode=3;
}
try { main(process.argv.slice(2)); }
catch (error) { process.stderr.write('LTE: '+(error instanceof LteError?error.message:'internal failure')+'\n'); process.exitCode=2; }
