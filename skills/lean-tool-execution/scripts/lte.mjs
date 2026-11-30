#!/usr/bin/env node
import { capabilities, route } from './lte-capabilities.mjs';
import { LteError, fail, readLocalJson } from './lte-json.mjs';
import { loadCatalog, catalogSummary, searchTools, describeTool } from './lte-catalog.mjs';
const HELP = 'Lean Tool Execution — LTE-02 catalog\nUsage:\n  node lte.mjs capabilities [--json] [--host-manifest FILE]\n  node lte.mjs route --tool-count N --result-bytes N [--json] [--host-manifest FILE]\n  node lte.mjs catalog import --file FILE\n  node lte.mjs tools search --catalog FILE --query TEXT [--detail name|description] [--limit N] [--expect-revision SHA256]\n  node lte.mjs tools describe --catalog FILE --id ID --expect-revision SHA256\nNo live MCP execution, network, writes or arbitrary code.\n';
function main(argv) {
  if (!argv.length || argv.length === 1 && ['--help','-h'].includes(argv[0])) { process.stdout.write(HELP); return; }
  if (Number(process.versions.node.split('.')[0]) < 22) fail('Node 22+ required');
  let [command,...args] = argv;
  if (['catalog','tools'].includes(command)) command+=' '+args.shift();
  const definitions={capabilities:['--host-manifest'],route:['--host-manifest','--tool-count','--result-bytes'],'catalog import':['--file'],'tools search':['--catalog','--query','--detail','--limit','--expect-revision'],'tools describe':['--catalog','--id','--expect-revision']};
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
  else {
    const catalog=loadCatalog(process.cwd(),options.get(command==='catalog import'?'--file':'--catalog'));
    if(command==='catalog import') result=catalogSummary(catalog);
    else if(command==='tools search') result=searchTools(catalog,{query:options.get('--query'),detail:options.get('--detail'),limit:options.has('--limit')?number('--limit'):10,expected:options.get('--expect-revision')});
    else result=describeTool(catalog,{id:options.get('--id'),expected:options.get('--expect-revision')});
  }
  const text=JSON.stringify(result,null,2)+'\n';
  if (Buffer.byteLength(text)>8192) fail('output byte limit');
  process.stdout.write(text);
}
try { main(process.argv.slice(2)); }
catch (error) { process.stderr.write('LTE: '+(error instanceof LteError?error.message:'internal failure')+'\n'); process.exitCode=2; }
