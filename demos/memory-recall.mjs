// Reproducible local CLI demonstration; synthetic data, disposable Git fixture.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const cli = fileURLToPath(new URL('../skills/lean-context-memory/scripts/lacc.mjs', import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc-demo-'));
const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' };
function run(bin, args, expected = 0) {
  const result = spawnSync(bin, args, {
    cwd: root, env, encoding: 'utf8', windowsHide: true,
    timeout: 30000, maxBuffer: 1024 * 1024,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, result.stderr + result.stdout);
  return result.stdout.trim();
}
const git = (...args) => run('git', args);
const lacc = (...args) => run(process.execPath, [cli, ...args]);
try {
  git('init', '-q');
  git('config', 'user.name', 'LACC Demo');
  git('config', 'user.email', 'demo@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', path.join(root, 'disabled-hooks'));
  git('config', 'core.fsmonitor', 'false');
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'src/tenant.ts'), 'export const tenantIsolation = true;\n');
  git('add', 'src/tenant.ts');
  git('commit', '-qm', 'Synthetic tenant isolation fixture');
  const revision = git('rev-parse', 'HEAD');
  lacc('init', '.', '--agent', 'codex');
  const q = String.fromCharCode(96);
  fs.writeFileSync(path.join(root, 'memory/topics/architecture.md'),
    '# Architecture\n- Tenant isolation is enabled | source: ' + q +
    'src/tenant.ts' + q + ' | verified: ' + q + revision + q + '\n');
  console.log('01 | A verified project fact was recorded in the synthetic fixture.');
  const query = ['search', '.', '--query', 'tenant isolation', '--json'];
  const recalled = JSON.parse(lacc(...query));
  assert.ok(recalled.results.some(item => item.fact.includes('Tenant isolation is enabled') && !item.review_required));
  console.log('02 | Fresh CLI recall found the verified fact:');
  console.log(JSON.stringify(recalled.results[0], null, 2));
  fs.writeFileSync(path.join(root, 'src/tenant.ts'), 'export const tenantIsolation = false;\n');
  const after = JSON.parse(lacc(...query));
  assert.ok(!after.results.some(item => item.fact.includes('Tenant isolation is enabled') && !item.review_required));
  console.log('03 | After source drift, the old fact is no longer returned as trusted.');
  console.log('PASS: synthetic local CLI recall/drift demonstration. Not a real-agent benchmark.');
} catch (error) {
  console.error('Demo did not complete:', error.message);
  process.exitCode = 1;
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
