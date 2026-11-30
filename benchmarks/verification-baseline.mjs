// Disposable local benchmark; no model, network, installer or project memory.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const own = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
let cliPath, mode='legacy';
for(let i=0;i<args.length;i+=2){
  if(args[i]==='--cli' && args[i+1]) cliPath=args[i+1];
  else if(args[i]==='--mode' && ['legacy','guarded','batch'].includes(args[i+1])) mode=args[i+1];
  else throw Error('Usage: node benchmarks/verification-baseline.mjs [--cli /path/to/lacc.mjs] [--mode legacy|guarded|batch]');
}
const cli = path.resolve(cliPath ?? path.join(own, '../skills/lean-context-memory/scripts/lacc.mjs'));
const flags=mode==='legacy'?[]:['--max-git-calls','512',...(mode==='batch'?['--batch-git']:[])];
if (!fs.statSync(cli).isFile()) throw Error('CLI must be a local file');
const gitVersion = spawnSync('git', ['--version'], { encoding: 'utf8', timeout: 10000, windowsHide: true });
if (gitVersion.status !== 0) throw Error('Git required');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc-verification-bench-'));
const results = [];
function run(bin, argv, cwd, env = process.env) {
  const r = spawnSync(bin, argv, { cwd, env, encoding: 'utf8', timeout: 180000, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  if (r.error) throw r.error;
  return r;
}
function git(dir, ...args) {
  const r = run('git', args, dir);
  if (r.status !== 0) throw Error('fixture Git failed: ' + r.stderr);
  return r.stdout.trim();
}
try {
  for (const count of [10,100,1000]) {
    for (const shared of [true,false]) {
      const dir = fs.mkdtempSync(path.join(root, 'case-'));
      git(dir,'init','-q');
      git(dir,'config','user.name','Fixture');
      git(dir,'config','user.email','fixture@example.test');
      git(dir,'config','commit.gpgsign','false');
      git(dir,'config','core.hooksPath',path.join(dir,'.disabled-hooks'));
      fs.mkdirSync(path.join(dir,'src'));
      const sources = Array.from({length: shared ? 1 : count},(_,i)=>'src/file'+i+'.txt');
      for (const source of sources) fs.writeFileSync(path.join(dir,source),'synthetic fixture\n');
      git(dir,'add','src'); git(dir,'commit','-qm','fixture');
      const head = git(dir,'rev-parse','HEAD');
      const init = run(process.execPath,[cli,'init',dir,'--agent','codex'],dir);
      if (init.status !== 0) throw Error('fixture initialization failed');
      const tick = String.fromCharCode(96);
      const facts = Array.from({length:count},(_,i)=>'- Synthetic fact '+i+' | source: '+tick+sources[shared?0:i]+tick+' | verified: '+tick+head+tick);
      fs.writeFileSync(path.join(dir,'memory/topics/architecture.md'),'# Architecture\n'+facts.join('\n')+'\n');
      const active = path.join(dir,'memory/ACTIVE_STATE.md');
      fs.writeFileSync(active,fs.readFileSync(active,'utf8').replace('UNSYNCED',head));
      for (let repetition=1;repetition<=3;repetition++) {
        const trace = path.join(root,'trace-'+count+'-'+shared+'-'+repetition+'.jsonl');
        const start=performance.now();
        const r=run(process.execPath,[cli,'session-check',dir,'--json',...flags],dir,{...process.env,GIT_TRACE2_EVENT:trace,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'});
        const elapsed=performance.now()-start;
        if (![0,1].includes(r.status)) throw Error('session-check failed: '+r.stderr);
        const report=JSON.parse(r.stdout);
        if (!fs.existsSync(trace)) throw Error('Git Trace2 evidence unavailable');
        const events=fs.readFileSync(trace,'utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
        const starts=events.filter(e=>e.event==='start').length;
        if (starts===0) throw Error('Git Trace2 start events unavailable');
        results.push({count,layout:shared?'shared':'unique',repetition,elapsed_ms:Math.round(elapsed*100)/100,git_start_events:starts,output_bytes:Buffer.byteLength(r.stdout),reviewed:report.reviewed_facts,observed:report.observed_facts,status:report.status,exit_code:r.status});
      }
    }
  }
  process.stdout.write(JSON.stringify({schema:'lacc.verification-baseline.v1',mode,platform:process.platform,node:process.version,git:gitVersion.stdout.trim(),note:'Three independent CLI invocations per fixture; OS caches uncontrolled. Git Trace2 start events are process starts, not model calls. Record tested CLI SHA separately. No token or peak memory measurement.',results},null,2)+'\n');
} finally {
  fs.rmSync(root,{recursive:true,force:true});
}
