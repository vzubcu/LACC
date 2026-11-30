import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Node-only source-trust regression cases retained from the cross-runtime oracle.
const here = path.dirname(fileURLToPath(import.meta.url));
const scripts = path.resolve(here, '../skills/lean-context-memory/scripts');
const nodeCli = path.join(scripts, 'lacc.mjs');
const timeout = 30000;

function call(bin, args, cwd, env = process.env) {
  const run = spawnSync(bin, args, {
    cwd, env: { ...env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
    encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024,
  });
  if (run.error) throw Error(bin + ' ' + args.join(' ') + ': ' + run.error.message);
  return run;
}
function invoke(bin, args, cwd, expected = 0) {
  const r = call(bin, args, cwd);
  assert.equal(r.status, expected, [bin, ...args].join(' ') + '\n' + r.stderr + r.stdout);
  return r;
}
function git(cwd, ...args) { return invoke('git', args, cwd).stdout.trim(); }
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc parity '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.name', 'LACC parity fixture');
  git(dir, 'config', 'user.email', 'fixture@example.test');
  git(dir, 'config', 'commit.gpgsign', 'false');
  git(dir, 'config', 'core.hooksPath', path.join(dir, '.lacc-no-hooks'));
  git(dir, 'config', 'core.fsmonitor', 'false');
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src/tenant.ts'), 'export const isolation = true;\n');
  git(dir, 'add', 'src/tenant.ts');
  git(dir, 'commit', '-qm', 'checked source');
  const commit = git(dir, 'rev-parse', 'HEAD');
  invoke(process.execPath, [nodeCli, 'init', dir, '--agent', 'codex'], dir);
  const topic = path.join(dir, 'memory/topics/architecture.md');
  const fact = (text, source = 'src/tenant.ts', revision = commit, state = 'confirmed') =>
    '- ' + text + ' | source: ' + String.fromCharCode(96) + source + String.fromCharCode(96) +
    ' | verified: ' + String.fromCharCode(96) + revision + String.fromCharCode(96) +
    ' | state: ' + state + ' | key: auth.tenant.isolation\n';
  fs.writeFileSync(topic, '# Architecture\n' + fact('Tenant isolation is mandatory'));
  return { dir, topic, fact, commit };
}
function jsonCommand(runtime, dir, command, flags = [], expected = 0) {
  const args = [nodeCli, command, dir, ...flags, '--json'];
  return JSON.parse(invoke(runtime.bin, args, dir, expected).stdout);
}
function compare(runtime, dir, { found, health, issue }) {
  const n = { kind: 'node', bin: process.execPath };
  for (const subject of [n]) {
    const search = jsonCommand(subject, dir, 'search', ['--query', 'tenant isolation']);
    assert.equal(search.results.length, found,
      subject.kind + ' should return ' + found + ' trusted facts');
    assert.ok(search.results.every(r => !r.review_required),
      subject.kind + ' returned an untrusted fact without review flag');
    const audit = jsonCommand(subject, dir, 'health', [], health === 'healthy' ? 0 : 1);
    assert.equal(audit.status, health, subject.kind + ' health status diverged');
    if (issue) assert.ok(audit.findings.some(r => r.code === issue),
      subject.kind + ' missing ' + issue + ': ' + JSON.stringify(audit.findings));
  }
}

test('Node preserves the source-trust contract independently of legacy runtimes', t => {
  const runtime = { kind: 'node', bin: process.execPath };

  // Source-trust regression uses only the native Node CLI.
  const healthy = fixture(t);
  compare(runtime, healthy.dir, { found: 1, health: 'healthy' });

  const dirty = fixture(t);
  fs.writeFileSync(path.join(dirty.dir, 'src/tenant.ts'), 'changed in worktree\n');
  compare(runtime, dirty.dir, { found: 0, health: 'review', issue: 'changed-source' });

  const stagedOnly = fixture(t);
  const source = path.join(stagedOnly.dir, 'src/tenant.ts');
  fs.writeFileSync(source, 'changed in index\n');
  git(stagedOnly.dir, 'add', 'src/tenant.ts');
  fs.writeFileSync(source, 'export const isolation = true;\n');
  compare(runtime, stagedOnly.dir, { found: 0, health: 'review', issue: 'changed-source' });

  const hidden = fixture(t);
  const hiddenSource = path.join(hidden.dir, 'src/tenant.ts');
  git(hidden.dir, 'update-index', '--assume-unchanged', 'src/tenant.ts');
  try {
    fs.writeFileSync(hiddenSource, 'hidden worktree change\n');
    compare(runtime, hidden.dir, { found: 0, health: 'review', issue: 'changed-source' });
  } finally {
    git(hidden.dir, 'update-index', '--no-assume-unchanged', 'src/tenant.ts');
  }

  const missing = fixture(t);
  fs.unlinkSync(path.join(missing.dir, 'src/tenant.ts'));
  compare(runtime, missing.dir, { found: 0, health: 'review', issue: 'missing-source' });

  const unavailable = fixture(t);
  fs.writeFileSync(unavailable.topic, '# Architecture\n' +
    unavailable.fact('Tenant isolation is mandatory', 'src/tenant.ts', 'deadbeef'));
  compare(runtime, unavailable.dir, { found: 0, health: 'review', issue: 'unavailable-commit' });

  const review = fixture(t);
  fs.writeFileSync(review.topic, '# Architecture\n' +
    review.fact('Tenant isolation is mandatory', 'src/tenant.ts', review.commit, 'review'));
  compare(runtime, review.dir, { found: 0, health: 'review', issue: 'pending-review' });

  const conflict = fixture(t);
  fs.appendFileSync(conflict.topic, conflict.fact('Tenant isolation can be disabled'));
  compare(runtime, conflict.dir, { found: 0, health: 'review', issue: 'potential-conflict' });
  for (const subject of [{ kind: 'node', bin: process.execPath }]) {
    const flagged = jsonCommand(subject, conflict.dir, 'search',
      ['--query', 'tenant isolation', '--include-review']);
    assert.equal(flagged.results.length, 2);
    assert.ok(flagged.results.every(row => row.review_required && row.potential_conflict));
  }

  const invalid = fixture(t);
  fs.writeFileSync(invalid.topic, '# Architecture\n- Tenant isolation has no provenance\n');
  compare(runtime, invalid.dir, { found: 0, health: 'review' });

  const bounded = fixture(t);
  fs.appendFileSync(path.join(bounded.dir, 'memory/ACTIVE_STATE.md'), '\nRésumé 🔒'.repeat(250));
  for (const subject of [{ kind: 'node', bin: process.execPath }]) {
    const bin = subject.bin;
    const args = [nodeCli, 'read', bounded.dir, '--max-bytes', '512'];
    const result = invoke(bin, args, bounded.dir);
    assert.ok(Buffer.byteLength(result.stdout, 'utf8') <= 512,
      subject.kind + ' exceeded UTF-8 read budget');
  }
});

test('legacy health read-only counts, literal pathspecs and multiple revisions survive Node migration',t=>{
  const {dir,topic,fact,commit}=fixture(t);
  const special='src/[value].ts';
  fs.writeFileSync(path.join(dir,special),'export const special = true;\n');
  git(dir,'add','--',special);git(dir,'commit','-qm','literal source');
  const next=git(dir,'rev-parse','HEAD');
  fs.writeFileSync(topic,'# Architecture\n'+fact('Tenant isolation is mandatory','src/tenant.ts',commit)+
    fact('Special source contract',special,next).replace('auth.tenant.isolation','auth.special.contract')+
    fact('Unchanged source at another revision','src/tenant.ts',next).replace('auth.tenant.isolation','auth.tenant.other'));
  const before=fs.readFileSync(topic);
  const runtime={bin:process.execPath};
  const healthy=jsonCommand(runtime,dir,'health');
  assert.equal(healthy.status,'healthy');assert.equal(healthy.findings_total,0);
  assert.ok(Number.isInteger(healthy.topics));assert.ok(Number.isInteger(healthy.topic_bytes));
  assert.deepEqual(healthy.findings,[]);assert.deepEqual(fs.readFileSync(topic),before);
  fs.writeFileSync(path.join(dir,special),'changed\n');
  const reviewed=jsonCommand(runtime,dir,'health',[],1);
  assert.ok(reviewed.findings.some(x=>x.code==='changed-source'&&x.location.includes(special)));
  assert.deepEqual(fs.readFileSync(topic),before);
});
test('Git index mode-only change requires review on every host',t=>{
  const {dir}=fixture(t);
  git(dir,'update-index','--chmod=+x','src/tenant.ts');
  const runtime={bin:process.execPath};
  const checked=jsonCommand(runtime,dir,'health',[],1);
  assert.ok(checked.findings.some(x=>x.code==='changed-source'));
  assert.equal(jsonCommand(runtime,dir,'search',['--query','tenant isolation']).results.length,0);
});
test('Node recall protects HOT state, rejects invalid UTF-8 and validates index pointers',t=>{
  const {dir}=fixture(t),runtime={bin:process.execPath};
  const index=path.join(dir,'memory/MEMORY_INDEX.md');
  fs.writeFileSync(index,'# Index\n- '+String.fromCharCode(96)+'topics/gone.md'+String.fromCharCode(96)+'\n');
  assert.ok(jsonCommand(runtime,dir,'health',[],1).findings.some(x=>x.code==='missing-topic-pointer'));
  fs.writeFileSync(index,'# Index\n'+'A'.repeat(15000));
  assert.ok(jsonCommand(runtime,dir,'health',[],1).findings.some(x=>x.code==='index-bytes'));
  const bounded=invoke(process.execPath,[nodeCli,'read',dir],dir);
  assert.match(bounded.stdout,/Last Synced Commit/);assert.match(bounded.stdout,/TRUNCATED/);
  assert.ok(Buffer.byteLength(bounded.stdout)<=8192);
  fs.writeFileSync(path.join(dir,'memory/topics/invalid.md'),Buffer.from([255,10]));
  const invalid=invoke(process.execPath,[nodeCli,'read',dir,'--topic','invalid.md'],dir,2);
  assert.doesNotMatch(invalid.stdout,/selection complete/i);
});
test('fenced examples and inline pipes cannot bypass fact parsing',t=>{
  const {dir,topic,fact}=fixture(t),runtime={bin:process.execPath};
  const q=String.fromCharCode(96);
  fs.writeFileSync(topic,'# Architecture\n~~~text\n- Example without evidence\n~~~\n'+fact('Run '+q+'npm test | tee test.log'+q));
  assert.equal(jsonCommand(runtime,dir,'health').status,'healthy');
  const search=jsonCommand(runtime,dir,'search',['--query','npm test']);
  assert.equal(search.results.length,1);
  assert.match(search.results[0].fact,/npm test \| tee test.log/);
});

test('legacy labeled retrieval fixture remains discoverable in the top five',t=>{
  const {dir,fact}=fixture(t),runtime={bin:process.execPath};
  fs.writeFileSync(path.join(dir,'memory/topics/decisions.md'),'# Decisions\n'+fact('Decision OIDC session renewal follows refresh-token rotation because replay is unsafe').replace('auth.tenant.isolation','auth.oidc.rotation'));
  fs.writeFileSync(path.join(dir,'memory/topics/lessons.md'),'# Lessons\n'+fact('Lesson event consumers require compatibility checks before payload changes').replace('auth.tenant.isolation','events.compatibility'));
  for(const [query,topic] of [['OIDC session renewal rotation','decisions.md'],['event consumers payload compatibility','lessons.md'],['tenant isolation','architecture.md']]){
    const result=jsonCommand(runtime,dir,'search',['--query',query,'--limit','5']);
    assert.ok(result.results.some(row=>row.location.includes(topic)),query);
  }
});
