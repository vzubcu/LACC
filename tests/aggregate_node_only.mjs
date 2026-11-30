#!/usr/bin/env node
// Strict inventory of native Node-only reports; never a release certificate.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const platforms = ['win32', 'linux', 'darwin'];
const shaPattern = /^[a-f0-9]{40}$/;
export function aggregateNative(reports, expected, head) {
  if (!shaPattern.test(head) || !Array.isArray(expected) || !expected.length ||
      new Set(expected).size !== expected.length) throw Error('invalid candidate SHA or suite inventory');
  const out = { schema: 1, candidate_sha: head, expected_node_suites: expected.length,
    platforms: Object.fromEntries(platforms.map(p => [p, 'UNVERIFIED'])), issues: [],
    automated_evidence: 'INCOMPLETE_OR_FAIL', legacy_acceptance: 'NOT_EVALUATED',
    host_agent_responses: 'UNVERIFIED', host_delivery: 'not-observed', release_gate: 'NOT_PASSED' };
  const seen = new Set();
  for (const r of reports) {
    const p = r?.platform;
    if (!platforms.includes(p)) { out.issues.push('invalid report platform'); continue; }
    if (seen.has(p)) { out.issues.push('duplicate platform: ' + p); out.platforms[p] = 'INCOMPLETE_OR_FAIL'; continue; }
    seen.add(p);
    try {
      if (r.schema !== 1 || r.scope !== 'one-local-native-host' || r.head !== head ||
          r.validation_mode !== 'node-only' || r.legacy_check !== 'NOT_RUN' || r.python !== null)
        throw Error('wrong schema, candidate SHA or validation scope');
      if (r.repo_status_before !== 'clean' || r.repo_status_after !== 'clean' ||
          r.node_core_status !== 'PASS' || r.local_suite_status !== 'PASS' ||
          r.installer_check !== 'PASS' || r.release_eligible !== false)
        throw Error('checkout or local/installer verdict incomplete');
      const version = /^v(\d+)\.(\d+)\.(\d+)$/.exec(r.node ?? '');
      if (!version || Number(version[1]) < 22 || Number(version[1]) === 22 && Number(version[2]) < 20 ||
          typeof r.git !== 'string' || !/^git version \d+\.\d+/.test(r.git))
        throw Error('Node 22.20+ and reported Git required');
      if (!Array.isArray(r.suite_results)) throw Error('missing suite results');
      const suites = new Map();
      for (const s of r.suite_results) {
        if (!s || typeof s.suite !== 'string' || suites.has(s.suite)) throw Error('invalid or duplicate suite');
        suites.set(s.suite, s);
      }
      if (suites.size !== expected.length + 1 || !suites.has('installer-smoke'))
        throw Error('unexpected suite inventory');
      for (const name of expected) {
        const s = suites.get(name);
        if (!s || s.status !== 'PASS' || s.exit_code !== 0 || s.error !== null || s.signal !== null ||
            s.complete !== true || !Number.isSafeInteger(s.tests) || s.tests < 1 || s.passed !== s.tests ||
            [s.failed, s.skipped, s.cancelled, s.todo].some(n => n !== 0)) throw Error('missing or incomplete suite: ' + name);
      }
      const installer = suites.get('installer-smoke');
      if (installer.status !== 'PASS' || installer.exit_code !== 0 || installer.error !== null || installer.signal !== null)
        throw Error('installer row not passing');
      out.platforms[p] = 'REPORTED_PASS';
    } catch (e) { out.platforms[p] = 'INCOMPLETE_OR_FAIL'; out.issues.push(p + ': ' + e.message); }
  }
  for (const p of platforms) if (!seen.has(p)) out.issues.push('missing native ' + p + ' report');
  if (!out.issues.length) out.automated_evidence = 'REPORTED_PASS_PENDING_INDEPENDENT_REVIEW';
  return out;
}
function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const expected = fs.readdirSync(path.join(root, 'tests')).filter(n => /^test_[a-z0-9_-]+\.mjs$/i.test(n) && n !== 'test_node_python_parity.mjs').sort();
  const git = args => spawnSync('git', ['-C', root, ...args], {encoding:'utf8', timeout:15000, windowsHide:true});
  const revision = git(['rev-parse','--verify','HEAD']), status = git(['status','--porcelain=v1','--untracked-files=all']);
  if (revision.status !== 0 || status.status !== 0 || status.stdout.trim()) throw Error('clean candidate checkout with Git required');
  const reports = process.argv.slice(2).map(file => {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size < 30 || stat.size > 1024 * 1024) throw Error('unsafe report file type or size');
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file)));
  });
  const result = aggregateNative(reports, expected, revision.stdout.trim());
  process.stdout.write(JSON.stringify(result,null,2)+'\n');
  return result.issues.length ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(); }
  catch (error) { process.stderr.write('ERROR: '+error.message+'\n'); process.exitCode=2; }
}
