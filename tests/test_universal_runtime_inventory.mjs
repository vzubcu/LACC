import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateUniversalRuntimeInventory } from './universal_runtime_inventory.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(
  path.join(root, 'tests/fixtures/universal-runtime-v4-inventory.json'), 'utf8'));

test('UR-4 inventories every shipped Bash/Python script without claiming parity', () => {
  const result = validateUniversalRuntimeInventory(root, manifest);
  assert.equal(result.status, 'INVENTORIED_NOT_MIGRATED');
  assert.equal(result.total, 18);
  assert.equal(result.bash, 5);
  assert.equal(result.python, 13);
  assert.equal(result.candidates, 16);
  assert.equal(result.gaps, 0);
  assert.equal(result.libraries, 2);
});
test('missing, duplicate, or unreviewed legacy scripts fail the migration gate', () => {
  for (const modify of [
    rows => rows.pop(),
    rows => rows.push({...rows[0]}),
    rows => rows[0].path = 'skills/lean-context-memory/scripts/../unsafe.py',
    rows => rows[0].migration = 'verified',
    rows => rows.find(row => row.migration === 'library-review').node_command = 'init',
  ]) {
    const sample = structuredClone(manifest);
    modify(sample.legacy);
    assert.throws(() => validateUniversalRuntimeInventory(root, sample), /UR-4/);
  }
});
test('a matching CLI command name is not declared equivalent to legacy behavior', () => {
  assert.ok(manifest.legacy.every(row => row.migration !== 'verified'));
  assert.ok(manifest.policy.includes('No deletion'));
  const sample = structuredClone(manifest);
  const candidate = sample.legacy.find(row => row.migration === 'candidate-unverified');
  candidate.node_command = 'nonexistent-command';
  assert.throws(() => validateUniversalRuntimeInventory(root, sample),
    /candidate CLI dispatch absent/);
});

test('BF candidates remain non-equivalent and preserve distinct legacy contracts', () => {
  const candidates = new Map(manifest.legacy.map(row => [row.path.split('/').at(-1), row]));
  for (const [names, command] of [
    [['ast-skeleton.sh', 'signatures.py'], 'signatures'],
    [['ctx-slice.sh', 'ctx_slice.py'], 'ctx-slice'],
    [['dep-graph.sh', 'dep_graph.py'], 'reference-scan'],
  ]) {
    for (const name of names) {
      assert.equal(candidates.get(name).migration, 'candidate-unverified');
      assert.equal(candidates.get(name).node_command, command);
    }
  }
  assert.equal(candidates.get('context-pressure.py').migration, 'candidate-unverified');
  assert.equal(candidates.get('context-pressure.py').node_command, 'context-pressure');
  assert.equal(candidates.get('session-totals.py').migration, 'candidate-unverified');
  assert.equal(candidates.get('session-totals.py').node_command, 'session-totals');
  assert.equal(candidates.get('usage-report.py').migration, 'candidate-unverified');
  assert.equal(candidates.get('usage-report.py').node_command, 'usage-report');
  assert.equal(candidates.get('memory-maintain.py').migration, 'candidate-unverified');
  assert.equal(candidates.get('memory-maintain.py').node_command, 'memory-maintain');
});
