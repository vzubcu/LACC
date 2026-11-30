#!/usr/bin/env node
import { capabilities, route } from './lte-capabilities.mjs';
import { LteError, fail, readLocalJson } from './lte-json.mjs';
const HELP = 'Lean Tool Execution — LTE-01 foundation\nUsage:\n  node lte.mjs capabilities [--json] [--host-manifest FILE]\n  node lte.mjs route --tool-count N --result-bytes N [--json] [--host-manifest FILE]\nNo live MCP execution, network, writes or arbitrary code.\n';
function main(argv) {
  if (!argv.length || argv.length === 1 && ['--help','-h'].includes(argv[0])) { process.stdout.write(HELP); return; }
  if (Number(process.versions.node.split('.')[0]) < 22) fail('Node 22+ required');
  const [command,...args] = argv;
  if (!['capabilities','route'].includes(command)) fail('unsupported command; see --help');
  const options = new Map();
  const allowed = new Set(['--json','--host-manifest',...(command==='route'?['--tool-count','--result-bytes']:[])]);
  for (let i=0;i<args.length;i++) {
    const key=args[i];
    if (!allowed.has(key) || options.has(key)) fail('invalid or duplicate option');
    if (key==='--json') options.set(key,true);
    else { const value=args[++i]; if (!value || value.startsWith('--')) fail('missing option value'); options.set(key,value); }
  }
  const declaration=options.has('--host-manifest')?readLocalJson(process.cwd(),options.get('--host-manifest')):null;
  if (options.has('--host-manifest') && declaration === null) fail('invalid host declaration');
  const number = key => { const value=options.get(key); if(typeof value!=='string'||!/^\d{1,10}$/.test(value)) fail('invalid workload estimate'); return Number(value); };
  const result=command==='capabilities'?capabilities(declaration):route({toolCount:number('--tool-count'),resultBytes:number('--result-bytes'),declaration});
  const text=JSON.stringify(result,null,2)+'\n';
  if (Buffer.byteLength(text)>8192) fail('output byte limit');
  process.stdout.write(text);
}
try { main(process.argv.slice(2)); }
catch (error) { process.stderr.write('LTE: '+(error instanceof LteError?error.message:'internal failure')+'\n'); process.exitCode=2; }
