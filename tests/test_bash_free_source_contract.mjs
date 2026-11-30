import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = [
  'skills/lean-context-memory/scripts/lacc.mjs',
  'skills/lean-context-memory/scripts/ctx-slice.mjs',
  'skills/lean-context-memory/scripts/reference-scan.mjs',
  'skills/lean-context-memory/scripts/signatures.mjs',
  'skills/lean-context-memory/scripts/lacc-git-parity.mjs',
  'skills/lean-context-memory/scripts/lacc-task-end.mjs',
  'tests/install_smoke.mjs',
];
test('portable Node path never invokes Bash or shell-evaluates untrusted arguments', () => {
  for (const relative of sources) {
    const content = fs.readFileSync(path.join(root, relative), 'utf8');
    assert.doesNotMatch(content,
      /(?:spawnSync|execFileSync|execSync|spawn)\(\s*['"](?:python(?:3(?:\.\d+)?)?|py|bash|sh|cmd(?:\.exe)?|powershell|pwsh)['"]/,
      'native command launched a shell: ' + relative);
    assert.doesNotMatch(content, /\bshell\s*:\s*true\b/,
      'native command enabled a shell: ' + relative);
    assert.doesNotMatch(content, /\beval\s*\(/,
      'native command uses eval: ' + relative);
  }
});
test('bundled CLI provides Native BF commands from one portable entrypoint', () => {
  const cli = fs.readFileSync(path.join(root, sources[0]), 'utf8');
  for (const command of ['ctx-slice','reference-scan','signatures','sync','init','task-end-review'])
    assert.ok(cli.includes(command), 'missing native command ' + command);
  assert.doesNotMatch(cli, /probe\(['"]bash['"]/,
    'native capabilities must not launch Bash to detect it');
});
test('installed runtime contains no Python or shell source files', () => {
  function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name);
    assert.equal(entry.isSymbolicLink(),false,full);
    if(entry.isDirectory()) walk(full);
    else assert.doesNotMatch(entry.name,/\.(?:py|sh|pyc)$/i,full);
  }}
  walk(path.join(root,'skills','lean-context-memory'));
});

test('tracked repository contains no retired executable files or legacy test harness',()=>{
  const result=spawnSync('git',['-C',root,'ls-files','-z'],{encoding:'utf8',timeout:15000,windowsHide:true});
  assert.equal(result.status,0,result.stderr);
  const files=result.stdout.split('\0').filter(Boolean);
  assert.ok(files.length>0);
  assert.deepEqual(files.filter(name=>/\.(?:py|sh|pyc)$/i.test(name)||name.startsWith('legacy/')),[]);
  assert.ok(!files.includes('tests/run_universal_runtime_diff.mjs'));
  assert.ok(!files.includes('tests/test_node_python_parity.mjs'));
});
