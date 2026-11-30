import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)),
  '../skills/lean-context-memory/scripts/lacc.mjs');

function execute(bin, args, cwd) {
  const r = spawnSync(bin, args, {
    cwd, encoding: 'utf8', windowsHide: true, timeout: 30000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
  });
  if (r.error) throw r.error;
  return r;
}
function git(dir, ...args) {
  const r = execute('git', args, dir);
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}
function node(dir, command, ...args) {
  const r = execute(process.execPath, [cli, command, dir, ...args], dir);
  return { ...r, report: JSON.parse(r.stdout) };
}
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc start gate '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.email', 'fixture@example.test');
  git(dir, 'config', 'user.name', 'Fixture');
  git(dir, 'config', 'commit.gpgsign', 'false');
  git(dir, 'config', 'core.hooksPath', path.join(dir, '.disabled-hooks'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src/auth.ts'), 'export const enabled = true;\n');
  git(dir, 'add', 'src/auth.ts'); git(dir, 'commit', '-qm', 'source');
  const head = git(dir, 'rev-parse', 'HEAD');
  const initialized = execute(process.execPath, [cli, 'init', dir, '--agent', 'codex'], dir);
  assert.equal(initialized.status, 0, initialized.stderr);
  fs.writeFileSync(path.join(dir, 'memory/topics/architecture.md'),
    ('# Architecture\n- Auth enabled | source: §src/auth.ts§ | verified: §' + head + '§\n')
      .replaceAll('§', String.fromCharCode(96)));
  return dir;
}
test('session-check is read-only and flags UNSYNCED checkpoint', t => {
  const dir = setup(t);
  const file = path.join(dir, 'memory/ACTIVE_STATE.md');
  const before = fs.readFileSync(file);
  const result = node(dir, 'session-check', '--json');
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.report.status, 'review');
  assert.ok(result.report.counts['unverified-checkpoint']);
  assert.deepEqual(fs.readFileSync(file), before);
});
test('session-check healthy after review-stamp, then detects dirty source', t => {
  const dir = setup(t);
  const stamp = execute(process.execPath, [cli, 'sync', dir, '--stamp'], dir);
  assert.equal(stamp.status, 0, stamp.stderr);
  let checked = node(dir, 'session-check', '--json');
  assert.equal(checked.status, 0, checked.stderr);
  assert.equal(checked.report.status, 'healthy');
  fs.writeFileSync(path.join(dir, 'src/auth.ts'), 'export const enabled = false;\n');
  checked = node(dir, 'session-check', '--json');
  assert.equal(checked.status, 1);
  assert.ok(checked.report.counts['changed-source']);
});
test('session-check marks oversized topic as incomplete', t => {
  const dir = setup(t);
  fs.writeFileSync(path.join(dir, 'memory/topics/gotchas.md'), '# Gotchas\n' + 'x'.repeat(1048577));
  const checked = node(dir, 'session-check', '--json');
  assert.equal(checked.status, 1);
  assert.equal(checked.report.status, 'incomplete');
  assert.equal(checked.report.scan_incomplete, true);
});
test('session-check fails closed without available git', t => {
  const dir = setup(t);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc nogit '));
  t.after(() => fs.rmSync(empty, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path'));
  env[process.platform === 'win32' ? 'Path' : 'PATH'] = empty;
  const r = spawnSync(process.execPath, [cli, 'session-check', dir, '--json'], {
    cwd: dir, env, encoding: 'utf8', windowsHide: true, timeout: 30000,
  });
  assert.equal(r.status, 1, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.ok(report.counts['unavailable-commit']);
});

// LACC-02a: scheduling is additive; the same verifier remains authoritative.
function seedFacts(dir, count) {
  const head = git(dir, 'rev-parse', 'HEAD');
  const tick = String.fromCharCode(96);
  const rows = Array.from({ length: count }, (_, i) =>
    '- ' + (i === count - 1 ? 'Payment ledger unique' : 'Auth record ' + i) +
    ' | source: ' + tick + 'src/auth.ts' + tick + ' | verified: ' + tick + head + tick);
  fs.writeFileSync(path.join(dir, 'memory/topics/architecture.md'), '# Architecture\n' + rows.join('\n') + '\n');
  const active = path.join(dir, 'memory/ACTIVE_STATE.md');
  fs.writeFileSync(active, fs.readFileSync(active, 'utf8').replace('UNSYNCED', head));
}
test('LACC-02 default cap remains 64; explicit full scope checks 100', t => {
  const dir = setup(t); seedFacts(dir, 100);
  const legacy = node(dir, 'session-check', '--json');
  assert.equal(legacy.report.reviewed_facts, 64);
  assert.equal(legacy.report.status, 'incomplete');
  assert.equal(legacy.report.verification, undefined);
  const result = node(dir, 'session-check', '--json', '--verify-limit', '100');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.report.status, 'healthy');
  assert.equal(result.report.verification.checked, 100);
  assert.equal(result.report.verification.withheld_observed, 0);
});
test('LACC-02 task scope finds late relevant fact without claiming full health', t => {
  const dir = setup(t); seedFacts(dir, 100);
  fs.writeFileSync(path.join(dir, 'src/auth.ts'), 'changed\n');
  const r = node(dir, 'session-check', '--json', '--query', 'Payment ledger', '--verify-limit', '1');
  assert.equal(r.status, 1);
  assert.equal(r.report.status, 'incomplete');
  assert.equal(r.report.verification.eligible, 1);
  assert.equal(r.report.verification.checked, 1);
  assert.equal(r.report.verification.withheld_observed, 99);
  assert.ok(r.report.items.some(x => x.code === 'changed-source' && x.location.includes(':101 ')));
  const absent = node(dir, 'session-check', '--json', '--query', 'nonexistent');
  assert.equal(absent.report.status, 'incomplete');
  assert.equal(absent.report.verification.checked, 0);
});
test('LACC-02 source reference budget withholds entire multi-source fact', t => {
  const dir = setup(t); seedFacts(dir, 1);
  const file = path.join(dir, 'memory/topics/architecture.md');
  const tick = String.fromCharCode(96);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(
    ' | verified:', ', ' + tick + 'src/missing.ts' + tick + ' | verified:'));
  const before = fs.readFileSync(file);
  const r = node(dir, 'session-check', '--json', '--source-limit', '1');
  assert.equal(r.status, 1);
  assert.equal(r.report.verification.checked, 0);
  assert.ok(r.report.verification.reasons.includes('source-reference-budget'));
  assert.deepEqual(fs.readFileSync(file), before);
});
test('LACC-02 exact inventory cap cannot hide later topic facts', t => {
  const dir = setup(t); seedFacts(dir, 1000);
  const extra = path.join(dir, 'memory/topics/zzz.md');
  const fact = fs.readFileSync(path.join(dir, 'memory/topics/architecture.md'), 'utf8').split('\n')[1];
  fs.writeFileSync(extra, '# Extra\n' + fact + '\n');
  const r = node(dir, 'session-check', '--json', '--verify-limit', '1000');
  assert.equal(r.status, 1);
  assert.equal(r.report.verification.checked, 1000);
  assert.equal(r.report.verification.inventory_incomplete, true);
  assert.equal(r.report.status, 'incomplete');
});
test('LACC-02 invalid limits and unrelated command flags fail closed', t => {
  const dir = setup(t);
  for (const args of [['session-check','--verify-limit','1001'], ['session-check','--source-limit','0'], ['session-check','--query','the'], ['read','--verify-limit','1']]) {
    const r = execute(process.execPath, [cli,args[0],dir,...args.slice(1)], dir);
    assert.equal(r.status, 2, r.stderr);
  }
});

test('LACC-02b budget exhaustion cannot report checked facts', t => {
  const dir = setup(t); seedFacts(dir, 10);
  for (const [flag, reason] of [['--max-git-calls','git-call-budget'],['--max-source-bytes','source-byte-budget']]) {
    const r = node(dir, 'session-check', '--json', flag, '1', '--verify-limit', '10');
    assert.equal(r.status, 1, r.stderr);
    assert.equal(r.report.status, 'incomplete');
    assert.equal(r.report.reviewed_facts, 0);
    assert.equal(r.report.verification.checked, 0);
    assert.equal(r.report.resources.stopped, reason);
  }
});
test('LACC-02b sufficient direct budgets preserve healthy result', t => {
  const dir = setup(t); seedFacts(dir, 10);
  const r = node(dir, 'session-check', '--json', '--max-git-calls', '64', '--max-source-files', '1');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.report.status, 'healthy');
  assert.equal(r.report.resources.stopped, null);
  assert.equal(r.report.resources.used.source_reads, 1);
  assert.ok(r.report.resources.used.git_calls <= 64);
});
test('LACC-02b rejects unsupported indirect budget and invalid values', t => {
  const dir = setup(t);
  for (const args of [['--deps','--max-git-calls','10'],['--verify-ms','0'],['--max-source-files','4097']]) {
    const r = execute(process.execPath, [cli,'session-check',dir,'--json',...args],dir);
    assert.equal(r.status, 2, r.stderr);
  }
});

test('LACC-03a batch metadata agrees with guarded oracle and reduces calls', t => {
  const dir = setup(t);
  const tick = String.fromCharCode(96);
  const sources = Array.from({length:20},(_,i)=>'src/file '+i+'.ts');
  sources.push('src/ș.ts','src/untracked.ts','src/deleted.ts');
  for (const source of sources.filter(x=>!x.includes('untracked'))) fs.writeFileSync(path.join(dir,source),'initial\n');
  git(dir,'add','src'); git(dir,'commit','-qm','batch sources');
  const rev=git(dir,'rev-parse','HEAD');
  fs.writeFileSync(path.join(dir,sources[0]),'dirty\n');
  fs.writeFileSync(path.join(dir,sources[1]),'staged\n'); git(dir,'add',sources[1]);
  git(dir,'update-index','--assume-unchanged',sources[2]);
  fs.writeFileSync(path.join(dir,sources[2]),'hidden dirty\n');
  fs.writeFileSync(path.join(dir,'src/untracked.ts'),'untracked\n');
  fs.unlinkSync(path.join(dir,'src/deleted.ts'));
  const factFile=path.join(dir,'memory/topics/architecture.md');
  fs.writeFileSync(factFile,'# Architecture\n'+sources.map((source,i)=>'- Fact '+i+' | source: '+tick+source+tick+' | verified: '+tick+rev+tick).join('\n')+'\n');
  const active=path.join(dir,'memory/ACTIVE_STATE.md');
  fs.writeFileSync(active,fs.readFileSync(active,'utf8').replace('UNSYNCED',rev));
  const before=fs.readFileSync(factFile);
  const args=['session-check','--json','--max-git-calls','512'];
  const old=node(dir,...args), batched=node(dir,...args,'--batch-git');
  assert.equal(old.status,1,old.stderr);
  assert.equal(batched.status,old.status,batched.stderr);
  for (const key of ['status','counts','items','reviewed_facts','observed_facts','scan_incomplete']) assert.deepEqual(batched.report[key],old.report[key]);
  assert.equal(batched.report.resources.stopped,null);
  assert.ok(batched.report.resources.used.git_calls < old.report.resources.used.git_calls);
  assert.deepEqual(fs.readFileSync(factFile),before);
});
