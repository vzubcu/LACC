#!/usr/bin/env node
"use strict";
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, checkMemory, conflicts, defaults, emitLimited, git, gitText, inventory, isGit, LIMITS, localPath, relevance, utf8, verifySources, words } from './lacc-core.mjs';
import { sessionCheck } from './lacc-session.mjs';
import { taskEndReview } from './lacc-task-end.mjs';
import { migrationAudit, migrationBackup, migrationInspect } from './lacc-migrate.mjs';
import { analyzeDependencyImpact, registeredImpactAdapters, IMPACT_LIMITS } from './lacc-impact.mjs';
import { handoffPublish, handoffList, handoffRead } from './lacc-handoff.mjs';
import { canonicalPreview, canonicalApply } from './lacc-cas.mjs';
import { transactionPreview, transactionApply, transactionInspect, transactionRecover } from './lacc-transaction.mjs';
import { dependencyGraphContract, createDependencyAdapterRegistry } from './lacc-graph-contract.mjs';
import { normalizeMemoryFindings, FINDING_SCHEMA } from './lacc-findings.mjs';
import { disclosureContract, DISCLOSURE_AGENT_RULES } from './lacc-disclosure.mjs';
import { buildDisclosureSummary, markDisclosureSeen } from './lacc-disclosure-ux.mjs';
import { buildAnswerDisclosure, auditSuppliedAnswer } from './lacc-answer-disclosure.mjs';
import { sliceContext } from './ctx-slice.mjs';
import { referenceScan } from './reference-scan.mjs';
import { signatures } from './signatures.mjs';
import { contextPressure } from './lacc-context-pressure.mjs';
import { sessionTotals } from './lacc-session-totals.mjs';
import { usageReport } from './lacc-usage-report.mjs';
import { maintenanceCli } from './lacc-maintenance.mjs';
import { assembleContext } from './lacc-context.mjs';
import { bm25Scores } from './lacc-ranking.mjs';
import { learningPropose,learningList,learningRead,learningReview } from './lacc-learning.mjs';
import { coordinate } from './lacc-coordination.mjs';
import { integrationContract } from './lacc-integration.mjs';
import { parsePorcelainZ, parseDiffNameStatusZ, changesOutsideMemory, formatGitChanges } from './lacc-git-parity.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skill = path.resolve(here, '..');
const START = '<!-- LEAN-CONTEXT-MEMORY:START -->';
const END = '<!-- LEAN-CONTEXT-MEMORY:END -->';
const actions = {
  'changed-source': 'Inspect current source and tests; revise or explicitly revalidate after review.',
  'missing-source': 'Find reviewed replacement source, never invent provenance.',
  'unsafe-source': 'Correct unsafe source path.',
  'untracked-source': 'Verify tracked evidence before confirming fact.',
  'unavailable-commit': 'Find valid checked commit before confirming fact.',
  'potential-conflict': 'Review conflicting claims; do not choose a winner automatically.',
  'pending-review': 'Keep pending until a reviewed check succeeds.',
  'invalid-fact': 'Repair formatting/provenance and review evidence.',
};

function options(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      if (['json', 'include-review', 'strict', 'stamp', 'apply', 'deps', 'reviewed', 'explain', 'detail', 'semantic', 'cache', 'batch-git'].includes(key)) opts[key] = true;
      else if (['query', 'agent', 'limit', 'max-bytes', 'topic', 'expect', 'snapshot', 'task', 'actor', 'message', 'expect-head', 'id', 'file', 'content-file', 'plan', 'claim', 'response-file', 'verify-limit', 'source-limit', 'verify-ms', 'max-git-calls', 'max-source-bytes', 'max-source-files','ranking','decision'].includes(key)) {
        if (!argv[i + 1] || argv[i + 1].startsWith('--')) throw Error('missing value for ' + arg);
        if (key === 'topic') (opts.topic ??= []).push(argv[++i]);
        else opts[key] = argv[++i];
      } else throw Error('unknown option: ' + arg);
    } else opts._.push(arg);
  }
  return opts;
}
function cap(root, opts) {
  const conf = budget(root).load_bytes;
  const value = opts['max-bytes'] == null ? conf : Number(opts['max-bytes']);
  if (!Number.isSafeInteger(value) || value < 512) throw Error('max-bytes must be an integer >= 512');
  return Math.min(value, conf);
}
function runtimeStatus() {
  const probe = (bin, argv) => { const r = spawnSync(bin, argv, { encoding: 'utf8', windowsHide: true, timeout: 3000 }); return r.error ? null : (r.stdout || r.stderr).trim().split('\n')[0]; };
  const result = {
    platform: process.platform, node: process.version,
    git: probe('git', ['--version']), python: null,
    // BF core never attempts to launch a legacy shell, even for detection.
    bash: null,
    commands: { init: true, 'ctx-slice': true, 'context-pressure': true, 'session-totals': true, 'usage-report': true, 'memory-maintain': true, context: true, 'reference-scan': true, signatures: true, read: true, search: true, health: true, doctor: true, sync: true, 'session-check': true, 'task-end-review': true, 'migration-audit': true, 'migration-backup': true, 'migration-inspect': true, 'integration-contract': true, 'coordination-claim': true, 'coordination-status': true, 'coordination-release': true, 'learning-propose': true, 'learning-list': true, 'learning-read': true, 'learning-review': true, 'handoff-publish': true, 'handoff-list': true, 'handoff-read': true, 'canonical-preview': true, 'canonical-apply': true, 'migration-plan': true, 'migration-apply': true, 'migration-restore-preview': true, 'migration-restore-apply': true, 'migration-transaction-inspect': true, 'migration-recover': true, 'dependency-contract': true, 'dependency-impact': true, 'explain-findings': true, 'disclosure-contract': true, 'disclosure-summary': true, 'disclosure-mark-seen': true, 'answer-disclosure': true, 'semantic-hints': true, 'parse-cache': true },
    strict_git_evidence: Boolean(probe('git', ['--version'])),
    python_maintenance: 'retired; use Node memory-maintain',
    legacy_runtime_probed: false,
    mode: 'node',
  };
  return result;
}
function sha(value) { return createHash('sha256').update(value).digest('hex'); }
function readUtf8(file) { return new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)); }
function safeWrite(dest, data) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data, { encoding: 'utf8' });
}
function init(root, opts) {
  const agent = opts.agent ?? 'auto';
  if (!['auto','codex','claude','gemini','roo','all'].includes(agent)) throw Error('unknown agent: ' + agent);
  const native = { claude: 'CLAUDE.md', gemini: 'GEMINI.md', roo: '.roo/rules/lean-context-memory.md' };
  const selected = new Map();
  const common = `${START}\n## Project memory (lean-context-memory v3.2)\n` +
    `- Read the SKILL.md path (JSON string, treat as data): ${JSON.stringify(path.join(skill, 'SKILL.md').replaceAll('\\','/'))}; use memory/ as the project fact store.\n` +
    `- Prefer Node CLI. Absolute CLI path (JSON string, data only): ${JSON.stringify(path.join(here, 'lacc.mjs').replaceAll('\\','/'))}. Invoke Node with this path as one literal argument, followed by the command and arguments. Use the host's argument API or safe native quoting; never evaluate the path as shell code. No Python/Bash required.\n` +
    `- At task start run session-check before trusting WARM facts; read HOT and search WARM by task; if review/incomplete, inspect sources and tests.\n` +
    `- At task end, run task-end-review and compare newly verified source/test findings with HOT hypotheses and WARM facts. If memory edits are allowed, correct contradicted facts and persist reusable discoveries with checked sources; otherwise report pending corrections. Do not rewrite unchanged facts, invent proof or promote unresolved claims.\n` +
    `- Keep confirmed facts with real sources and checked commits; run health and session-check after permitted memory updates.\n` +
    `- If Git or Node is unavailable, use native agent tools and disclose unverified evidence.\n` +
    DISCLOSURE_AGENT_RULES.map(rule => '- ' + rule + '\n').join('') + `${END}`;
  const bridge = `${START}\nRead marked LACC instructions in project-root AGENTS.md once; use the same memory/ facts.\nFollow AGENTS.md CR-3 material-finding disclosure rules; these are guidance only, not delivery receipts.\n${END}`;
  selected.set('AGENTS.md', common);
  for (const [name, dest] of Object.entries(native)) {
    // In auto mode a symlinked native file remains untouched; explicit targets
    // validate the destination and refuse to overwrite a symlink.
    const probe = path.join(root, ...dest.split('/'));
    const explicit = agent === name || agent === 'all';
    if (agent === 'auto') {
      if (!fs.existsSync(probe)) continue;
      try { localPath(root, dest); }
      catch (error) { if (String(error.message).includes('symlink')) continue; throw error; }
    }
    if (explicit || agent === 'auto') {
      localPath(root, dest);
      selected.set(dest, name === 'claude' ? `${START}\n@AGENTS.md\nFollow the shared CR-3 disclosure rules; LACC cannot confirm user-visible delivery.\n${END}` : bridge);
    }
  }
  const templatePaths = ['MEMORY_INDEX.md','ACTIVE_STATE.md','topics/architecture.md','topics/db-and-api.md','topics/gotchas.md','topics/decisions.md','topics/lessons.md'];
  const output = [];
  const manifest = localPath(root, 'memory/.bootstrap.json');
  const generated = fs.existsSync(manifest) ? JSON.parse(readUtf8(manifest)) : {};
  if (!generated || typeof generated !== 'object' || Array.isArray(generated) ||
      Object.entries(generated).some(([key, value]) =>
        typeof key !== 'string' || typeof value !== 'string'))
    throw Error('invalid bootstrap manifest');
  const next = { ...generated };
  for (const [dest, block] of selected) {
    const target = localPath(root, dest);
    const existing = fs.existsSync(target) ? readUtf8(target) : '# Agent Instructions\n';
    if (existing.split(START).length !== existing.split(END).length || existing.split(START).length > 2 || (existing.includes(START) && existing.indexOf(END) < existing.indexOf(START))) throw Error('ambiguous instruction markers: ' + dest);
    const updated = existing.includes(START) ? existing.replace(new RegExp(START + '[\\s\\S]*?' + END), block) : existing.replace(/\n*$/, '') + '\n\n' + block + '\n';
    const created = !fs.existsSync(target) || sha(fs.readFileSync(target)) === generated[dest];
    if (created) next[dest] = sha(updated);
    else delete next[dest];
    output.push([target, updated]);
  }
  const templates = templatePaths.map(rel =>
    [localPath(root, 'memory/' + rel), path.join(skill, 'templates', ...rel.split('/'))]);
  // Preflight ALL destinations before creating ANY template, instruction,
  // or manifest file. Existing user memory is never silently replaced.
  for (const [dest, template] of templates) {
    if (!fs.statSync(template).isFile()) throw Error('missing skill template: ' + template);
    if (fs.existsSync(dest) && !fs.statSync(dest).isFile())
      throw Error('memory template destination is not a regular file: ' + dest);
  }
  for (const [dest] of output) if (fs.existsSync(dest) && !fs.statSync(dest).isFile())
    throw Error('instruction destination is not a regular file: ' + dest);
  if (fs.existsSync(manifest) && !fs.statSync(manifest).isFile())
    throw Error('bootstrap manifest destination is not a regular file');
  const missing = templates.filter(([dest]) => !fs.existsSync(dest));
  const manifestData = JSON.stringify(next, null, 2) + '\n';
  for (const [dest, template] of missing) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(template, dest);
  }
  for (const [dest, value] of output)
    if (!fs.existsSync(dest) || readUtf8(dest) !== value) safeWrite(dest, value);
  if (!fs.existsSync(manifest) || readUtf8(manifest) !== manifestData) safeWrite(manifest, manifestData);
  return { status: 'initialized', agent, created_templates: missing.length,
    maintained_paths: [...selected.keys()] };
}
function readMemory(root, opts) {
  const max = cap(root, opts), topic = opts.topic ?? [];
  const selected = topic.length ? topic.map(x => 'memory/topics/' + x) : ['memory/ACTIVE_STATE.md', 'memory/MEMORY_INDEX.md'];
  const files = [...new Set(selected)].map(name => [name, localPath(root, name)]);
  for (const [, file] of files) if (!fs.statSync(file).isFile()) throw Error('missing memory file');
  const suffix = '\n[TRUNCATED: memory load budget reached; narrow read.]\n';
  const finish = '\n[Memory selection complete; other topics were not loaded.]\n';
  let result = '';
  let truncated = false;
  for (const [name, file] of files) {
    const header = '## ' + name + '\n';
    const body = readUtf8(file) + '\n';
    if (utf8(result + header + body + finish) <= max) result += header + body;
    else {
      truncated = true;
      const budget = max - utf8(result + header + suffix);
      if (budget <= 0) break;
      let fragment = '';
      for (const char of body) { if (utf8(fragment + char) > budget) break; fragment += char; }
      result += header + fragment;
      break;
    }
  }
  const output = result + (truncated ? suffix : finish);
  if (utf8(output) > max) throw Error('memory output exceeds budget');
  return output;
}
function searchMemory(root, opts) {
  const query = opts.query;
  if (typeof query !== 'string' || utf8(query) > 256 || words(query).size === 0) throw Error('--query requires meaningful terms, max 256 bytes');
  const limit = opts.limit == null ? 5 : Number(opts.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 20) throw Error('--limit must be 1..20');
  const all = inventory(root);
  const ambiguous = conflicts(all.facts);
  const requestedRanking=opts.ranking??'lexical';
  const ranked=requestedRanking==='bm25'?bm25Scores(query,all.facts):null;
  const matches = all.facts.map((row,i) => ({ ...row, score: ranked?.scores?.[i]??relevance(query, row), potential_conflict: Boolean(row.key && ambiguous.has(row.key)), conflict_check_incomplete: Boolean(row.key && all.incomplete) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.location.localeCompare(b.location));
  const limited = matches.length > LIMITS.candidateCount;
  const candidates = matches.slice(0, LIMITS.candidateCount);
  const states = verifySources(root, candidates);
  const dependencies = opts.deps ? analyzeDependencyImpact(root, candidates, { explain: Boolean(opts.explain), semantic: Boolean(opts.semantic), cache: Boolean(opts.cache) }).byFact : new Map();
  const selected = [];
  const diagnosticIssues = [];
  for (const row of candidates) {
    const problems = states.get(row.location) ?? [];
    const freshness = problems[0]?.code ?? 'source-unchanged';
    const dep = dependencies.get(row.location);
    const dependency_issues = dep?.issues ?? [];
    if (opts.explain) {
      for (const item of problems) diagnosticIssues.push({ ...item, location: row.location });
      for (const item of dependency_issues) diagnosticIssues.push({ ...item, location: row.location });
      if (row.potential_conflict) diagnosticIssues.push({ code: 'potential-conflict', location: row.location });
      if (row.state !== 'confirmed') diagnosticIssues.push({ code: 'pending-review', location: row.location });
      if (row.conflict_check_incomplete) diagnosticIssues.push({ code: 'scan-incomplete', location: row.location });
    }
    const review_required = row.state !== 'confirmed' || freshness !== 'source-unchanged' || row.potential_conflict || row.conflict_check_incomplete || dependency_issues.length > 0;
    if (!review_required || opts['include-review'])
      selected.push({ ...row, freshness, review_required,
        ...(opts.deps ? { dependency_scope: dep?.scope, dependency_issues,
          dependency_local_scan_complete: Boolean(dep?.complete) } : {}) });
  }
  const result = {
    query, status: (all.incomplete || limited || ranked?.reason ? 'incomplete' : 'complete'), results: selected.slice(0, limit),
    ...(opts.ranking !== undefined ? { ranking: { requested: requestedRanking, effective: ranked?.scores ? 'bm25' : 'lexical', fallback_reason: ranked?.reason ?? null } } : {}),
    stats: { matched: matches.length, invalid_facts: all.invalid.length, skipped_untrusted: candidates.length - selected.length, scan_incomplete: all.incomplete, verification_limited: limited, returned: Math.min(selected.length, limit), output_truncated: selected.length > limit },
    note: opts.deps ? 'Experimental bounded static cross-language dependency scan. Unknown MSBuild symbols, Composer autoload and Python runtime imports require review; no semantic proof.' : 'Only explicitly cited Git sources are checked; indirect dependencies not verified by default.',
    ...(opts.explain ? normalizeMemoryFindings([
      ...diagnosticIssues, ...(all.incomplete || limited || ranked?.reason ? [{ code: 'scan-incomplete', location: 'memory/topics' }] : []),
    ], { facts: new Map(candidates.map(row => [row.location, row])) }) : {}),
  };
  let output = emitLimited(result, cap(root, opts));
  const decoded = JSON.parse(output);
  decoded.stats.returned = decoded.results.length;
  decoded.stats.output_truncated ||= decoded.results.length < selected.length;
  output = emitLimited(decoded, cap(root, opts));
  if (opts.json) return output;
  const content = JSON.parse(output);
  const header = `MEMORY SEARCH ${query}: ${content.results.length} facts; incomplete=${content.status === 'incomplete'}\n`;
  const footer = `[Output truncated=${content.stats.output_truncated}]\n`;
  const rows = [];
  for (const r of content.results) {
    const line = `- [${r.review_required ? 'REVIEW' : 'confirmed'}; ${r.freshness}] ${r.location}: ${r.fact} | sources: ${r.sources.join(', ')}\n`;
    if (utf8(header + rows.join('') + line + footer) > cap(root, opts)) break;
    rows.push(line);
  }
  return header + rows.join('') + footer;
}
function health(root, opts) {
  const result = checkMemory(root, { sourceDetails: Boolean(opts.explain) });
  const report = opts.explain
    ? { ...result, ...normalizeMemoryFindings(result.findings) } : result;
  const out = opts.json
    ? (opts.explain ? emitLimited(report, cap(root, opts)) : JSON.stringify(report) + '\n')
    : `${result.status.toUpperCase()}: ${result.findings_total} findings; ${result.topics} topics\n` +
      result.findings.slice(0, 18).map(x => `- ${x.code}: ${x.location}`).join('\n') +
      (opts.explain ? '[Use --json for normalized explanations; agent output only.]\n' : '\n');
  return { text: out, code: result.status === 'healthy' ? 0 : 1 };
}
function doctor(root, opts) {
  const health = checkMemory(root, { sourceDetails: Boolean(opts.explain) }), max = cap(root, opts);
  const limit = opts.limit == null ? 20 : Number(opts.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw Error('--limit must be 1..50');
  const issues = health.findings.map(x => ({ code: x.code, location: x.location, action: actions[x.code] ?? 'Investigate with memory-health.py and current code before correcting facts.' }));
  const counts = {};
  for (const issue of issues) counts[issue.code] = (counts[issue.code] ?? 0) + 1;
  const data = { status: issues.length ? 'review' : 'healthy', total_issues: issues.length, counts, items: issues.slice(0, limit), output_truncated: issues.length > limit, note: 'Read-only. No fact corrected; semantic review required.', ...(opts.explain ? normalizeMemoryFindings(health.findings) : {}) };
  const output = emitLimited(data, max), parsed = JSON.parse(output);
  if (opts.json) return { text: output, code: issues.length ? 1 : 0 };
  const header = parsed.status.toUpperCase() + ': ' + parsed.total_issues + ' issues\n';
  const footer = '[Truncated=' + parsed.output_truncated + ']\n';
  const parts = [];
  for (const issue of parsed.items) {
    const line = `- ${issue.code}: ${issue.location}; ${issue.action}\n`;
    if (utf8(header + parts.join('') + line + footer) > max) break;
    parts.push(line);
  }
  return { text: header + parts.join('') + footer, code: issues.length ? 1 : 0 };
}
function sync(root, opts) {
  const file = localPath(root, 'memory/ACTIVE_STATE.md');
  if (!fs.existsSync(file) || !fs.statSync(file).isFile())
    throw Error('missing or unsafe ACTIVE_STATE.md; run init first');
  const state = readUtf8(file);
  const match = [...state.matchAll(/^- \*\*Last Synced Commit\*\*: `([^`]+)`[ \t]*$/gm)];
  const strict = Boolean(opts.strict || opts.stamp);
  if (match.length !== 1) return { text: 'REVIEW: exactly one Last Synced Commit required\n', code: strict ? 1 : 0 };
  const head = git(root, ['rev-parse','--verify','HEAD']);
  if (!head.ok) return { text: 'REVIEW: Git history unavailable; source evidence unverified\n', code: strict ? 1 : 0 };
  const current = gitText(head), previous = match[0][1];
  const valid = /^[a-f\d]{7,40}$/i.test(previous) && git(root, ['rev-parse', '--verify', previous + '^{commit}']).ok;
  const dirty = git(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all']);
  if (!dirty.ok) throw Error('git status failed');
  // Git -z rename/copy records include two paths; never treat the second
  // token as a separate file or silently lose source provenance.
  const status = changesOutsideMemory(parsePorcelainZ(dirty.stdout));
  const manifest = localPath(root, 'memory/.bootstrap.json');
  let generated = {};
  if (fs.existsSync(manifest)) {
    try {
      const value = JSON.parse(readUtf8(manifest));
      if (value && typeof value === 'object' && !Array.isArray(value) &&
          Object.values(value).every(x => typeof x === 'string')) generated = value;
    } catch { /* invalid ownership metadata never suppresses dirty files */ }
  }
  const whitelist = new Set([
    'AGENTS.md','CLAUDE.md','GEMINI.md','.roo/rules/lean-context-memory.md',
  ]);
  const clean = status.filter(row => {
    if (row.status !== '??' || !whitelist.has(row.path)) return true;
    try { return sha(fs.readFileSync(localPath(root, row.path))) !== generated[row.path]; }
    catch { return true; }
  });
  const diff = valid ? git(root, ['diff', '--name-status', '-z', previous, current]) : null;
  if (valid && !diff.ok) throw Error('Git diff failed');
  const committed = diff ? changesOutsideMemory(parseDiffNameStatusZ(diff.stdout)) : [];
  let output = formatGitChanges(committed, 'Committed drift') +
    formatGitChanges(clean, 'Working-tree drift');
  if (!valid) output += 'REVIEW: checkpoint unavailable or unverified\n';
  if (opts.stamp && ((!valid && previous !== 'UNSYNCED') || clean.length)) return { text: output + 'REVIEW: cannot stamp dirty sources or an unavailable prior commit\n', code: 1 };
  if (strict) {
    const checked = checkMemory(root);
    if (checked.findings_total) return { text: output + `REVIEW: memory-health has ${checked.findings_total} findings\n`, code: 1 };
  }
  if (opts.stamp) {
    const updated = state.replace(/^- \*\*Last Synced Commit\*\*: `([^`]+)`[ \t]*$/m, `- **Last Synced Commit**: \`${current}\``);
    if (updated.split(/\r\n|\n|\r/).length > LIMITS.stateLines || utf8(updated) > LIMITS.stateBytes) return { text: output + 'REVIEW: checkpoint too large\n', code: 1 };
    safeWrite(file, updated);
    return { text: output + 'STAMPED: Git evidence checked; semantic review remains agent responsibility\n', code: 0 };
  }
  const review = !valid || committed.length || clean.length;
  return { text: output + (review ? 'REVIEW: inspect source changes\n' : 'NO SOURCE DRIFT; not semantic proof\n'), code: strict && review ? 1 : 0 };
}
function help() { return `LACC Runtime v3.2 — node lacc.mjs <command> [project_dir] [flags]\nCommands: capabilities, init, sync, ctx-slice, context-pressure, session-totals, usage-report, memory-maintain, context, reference-scan, signatures, read, search, health, doctor, session-check, migration-audit, migration-backup, migration-inspect, task-end-review, integration-contract, coordination-claim, coordination-status, coordination-release, learning-propose, learning-list, learning-read, learning-review, handoff-publish, handoff-list, handoff-read, canonical-preview, canonical-apply, migration-plan, migration-apply, migration-restore-preview, migration-restore-apply, migration-transaction-inspect, migration-recover, dependency-contract, dependency-impact, disclosure-contract, disclosure-summary, disclosure-mark-seen, answer-disclosure\nFlags: --agent auto|claude|codex|gemini|roo|all; --query TEXT; --topic FILE;\n --json; --include-review; --explain (normalized, agent-only); --detail (disclosure summary); --deps (experimental); --semantic (literal JS/TS alias hints); --cache (private parse-token writes); --limit N; --max-bytes N; --strict; --stamp; --apply; --expect DIGEST; --snapshot DIGEST; --file PATH; --content-file PATH; --plan PATH; --id DIGEST; --task ID; --expect-head SHA; --reviewed; --claim TEXT; --response-file PATH (answer-disclosure only)\nCore Node commands require no Python, Bash, WSL, cloud SDK, or external npm packages.\nFor session-check: optional --query TEXT (task scope), --verify-limit 1..1000, --source-limit 1..4096.\nDirect evidence budgets (no --deps): --verify-ms 1..120000; --max-git-calls 1..8192; --max-source-bytes 1..67108864; --max-source-files 1..4096; --batch-git (experimental metadata batching, enables resource guard).\nFor search/context: --ranking lexical|bm25 (experimental, default lexical).\nFor context: node lacc.mjs context . --query TEXT --max-bytes N --json (read-only preview).\nFor memory-maintain: node lacc.mjs memory-maintain compact|revalidate [project_dir] [--json] (reviewed apply requires --apply --expect DIGEST --reviewed).\nFor usage-report: node lacc.mjs usage-report compare BASELINE.jsonl OPTIMIZED.jsonl --json (or capture-api, capture-codex, capture-codex-exec; see benchmark guide).\nFor session-totals: node lacc.mjs session-totals BASELINE.jsonl OPTIMIZED.jsonl [--json].\nFor context-pressure: node lacc.mjs context-pressure --used-context-tokens N --context-window W [--json] (or --input-tokens / --codex-trace FILE|-).\nFor ctx-slice: node lacc.mjs ctx-slice [file|-] [max_lines=100] [--keep].\nFor reference-scan: node lacc.mjs reference-scan FILE [SYMBOL] [--signal LITERAL].\nFor signatures: node lacc.mjs signatures FILE [--no-python] (heuristic; --require-ast refuses unsupported exact AST).\nGit is needed for trusted provenance; without it retrieval excludes unverifiable facts.\n` }
export function main(argv = process.argv.slice(2)) {
  const [command = 'help', ...args] = argv;
  if (['help', '--help', '-h'].includes(command)) { process.stdout.write(help()); return 0; }
  const opts = options(args);
  const root = path.resolve(opts._[0] || '.');
  if (opts._.length > 1) throw Error('only one project_dir is allowed');
  if (opts.ranking !== undefined && (!['search','context'].includes(command) || !['lexical','bm25'].includes(opts.ranking)))
    throw Error('--ranking lexical|bm25 requires search or context');
  if (['verify-limit','source-limit','verify-ms','max-git-calls','max-source-bytes','max-source-files','batch-git'].some(key => opts[key] !== undefined) && command !== 'session-check')
    throw Error('verification budget flags require session-check');
  if ((opts.semantic || opts.cache) &&
      !['search','session-check','dependency-impact',
        'disclosure-summary','disclosure-mark-seen','answer-disclosure'].includes(command))
    throw Error('--semantic and --cache require a dependency analysis command');
  if ((opts.semantic || opts.cache) && command!=='dependency-impact' && !opts.deps)
    throw Error('--semantic and --cache require explicit --deps');

  if (command === 'capabilities') { process.stdout.write(JSON.stringify(runtimeStatus(), null, 2) + '\n'); return 0; }
  if (command === 'integration-contract') { process.stdout.write(JSON.stringify(integrationContract())+'\n');return 0; }
  if (command === 'disclosure-contract') { process.stdout.write(JSON.stringify(disclosureContract(), null, 2) + '\n'); return 0; }
  if (command === 'dependency-contract') {
    process.stdout.write(JSON.stringify({
      status: 'experimental-cross-language-static-reverse',
      ...dependencyGraphContract,
      registeredAdapters: registeredImpactAdapters(),
      reverseTraversalImplemented: true,
      currentJsTsPrototypeSeparate: false,
      note: 'RD-3 opt-in static adapters cover JS/TS relative imports, .NET project references, literal PHP includes/Composer manifests and Python local imports. Compiler symbols, PSR-4 runtime resolution, dynamic imports and unknown dependencies require review; no semantic guarantee.',
    }, null, 2) + '\n');
    return 0;
  }
  if (!fs.statSync(root).isDirectory()) throw Error('invalid project directory');
  if (command === 'init') { process.stdout.write(JSON.stringify(init(root, opts), null, 2) + '\n'); return 0; }
  if (command === 'disclosure-summary' || command === 'disclosure-mark-seen') {
    if (!opts.task) throw Error('--task is required for disclosure commands');
    const maxBytes = cap(root, opts);
    const scan = sessionCheck(root, {
      json: true, explain: true, deps: Boolean(opts.deps), semantic: Boolean(opts.semantic), cache: Boolean(opts.cache), maxBytes,
    });
    const parsed = JSON.parse(scan.text);
    if (command === 'disclosure-mark-seen') {
      const text = markDisclosureSeen(root, parsed, {
        task: opts.task, id: opts.id,
        expectedHead: opts['expect-head'], maxBytes,
      });
      process.stdout.write(text);
      return 0;
    }
    const limit = opts.limit == null ? 6 : Number(opts.limit);
    const summary = buildDisclosureSummary(root, parsed, {
      task: opts.task, detail: Boolean(opts.detail), limit, maxBytes,
    });
    if (opts.json) process.stdout.write(summary);
    else {
      const result = JSON.parse(summary);
      const header = 'DISCLOSURE SUMMARY: ' + result.status +
        '; groups=' + result.total_groups + '; unresolved=' +
        result.unresolved_findings + '; new=' + result.new_findings +
        '; seen-markers=' + result.seen_markers + '\n';
      const lines = result.results.map(group =>
        '- ' + group.focus + ': ' + group.findings + ' unresolved (' +
        group.new_findings + ' new, ' + group.seen_markers +
        ' seen markers); ' + group.kinds.join(', ') + '\n');
      const footer = '[No memory facts resolved; user delivery not observed. ' +
        'Use --json --detail for finding IDs.]\n';
      let out = header;
      for (const line of lines) {
        if (utf8(out + line + footer) > maxBytes) break;
        out += line;
      }
      process.stdout.write(out + footer);
    }
    return parsed.status === 'healthy' && !parsed.scan_incomplete &&
      !parsed.diagnostics_truncated && !parsed.output_truncated ? 0 : 1;
  }
  if (command === 'answer-disclosure') {
    if (!opts.query) throw Error('answer-disclosure requires --query');
    if (opts['include-review']) throw Error('answer-disclosure never returns raw review facts');
    const maxBytes = cap(root, opts);
    // Reuse the EXACT existing trust-filtered search/Git verdict. A
    // bounded diagnostic lost to search byte caps remains incomplete.
    const searched = JSON.parse(searchMemory(root, {
      ...opts, json: true, explain: true, limit: 1,
    }));
    const limit = opts.limit == null ? 4 : Number(opts.limit);
    const result = buildAnswerDisclosure(searched, {
      claim: opts.claim ?? '', limit,
    });
    if (opts['response-file']) {
      const answerPath = localPath(root, opts['response-file']);
      const stat = fs.statSync(answerPath);
      if (!stat.isFile() || stat.size > 65536)
        throw Error('response-file must be a regular file of at most 65536 bytes');
      result.supplied_response_audit = auditSuppliedAnswer(
        result, readUtf8(answerPath));
    }
    process.stdout.write(emitLimited(result, maxBytes));
    return result.supplied_response_audit?.status === 'canonical-warning-missing' ? 1 : 0;
  }
  if (command === 'context') {
    if (typeof opts.query !== 'string' || utf8(opts.query) > 256 || !words(opts.query).size)
      throw Error('context requires meaningful --query, max 256 bytes');
    if (opts['include-review'] || opts.cache || opts.apply || opts.stamp || opts.topic || opts.semantic)
      throw Error('context is read-only and does not accept review prose, cache, write, topic or semantic options');
    const maxBytes=cap(root,opts), internalBytes=Math.min(32768,budget(root).load_bytes);
    let session=null,search=null,hot=null,disclosure=null;
    // Existing routines remain the evidence oracle; no second trust algorithm.
    // A low upstream budget becomes explicitly unavailable, never a clean result.
    const collect=fn=>{try{return fn();}catch(error){if(/response metadata exceeds output budget|memory output exceeds budget/.test(error.message))return null;throw error;}};
    session=collect(()=>JSON.parse(sessionCheck(root,{json:true,explain:true,deps:Boolean(opts.deps),maxBytes:internalBytes}).text));
    search=collect(()=>JSON.parse(searchMemory(root,{...opts,json:true,explain:true,'max-bytes':internalBytes})));
    if(search)disclosure=buildAnswerDisclosure(search,{limit:10});
    hot=collect(()=>readMemory(root,{'max-bytes':internalBytes}));
    const result=assembleContext({session,search,hot,disclosure,maxBytes});
    process.stdout.write(result.text);
    return result.code;
  }
  if (command === 'read') { process.stdout.write(readMemory(root, opts)); return 0; }
  if (command === 'search') { process.stdout.write(searchMemory(root, opts)); return 0; }
  if (command === 'dependency-impact') {
    const count = opts.limit == null ? 20 : Number(opts.limit);
    if (!Number.isSafeInteger(count) || count < 1 || count > 20)
      throw Error('--limit must be 1..20');
    const inv = inventory(root, { bounded: true, maximumFacts: IMPACT_LIMITS.facts });
    const analysis = analyzeDependencyImpact(root, inv.facts, { explain: Boolean(opts.explain), semantic: Boolean(opts.semantic), cache: Boolean(opts.cache) });
    const affected = inv.facts.map(row => ({
      fact_id: row.key ?? row.location, location: row.location,
      sources: row.sources, verified: row.revision,
      trust: row.state, ...(analysis.byFact.get(row.location) ?? {
        issues: [{ code: 'dependency-coverage-incomplete', source: '', dependency: 'not-scanned' }],
        complete: false,
      }),
    })).filter(x => x.issues.length || x.trust !== 'confirmed');
    const incomplete = inv.incomplete || inv.invalid.length > 0 ||
      inv.unsupported.length > 0 ||
      analysis.statistics.truncated || analysis.statistics.reportedScopeIncomplete ||
      affected.some(x => x.issues.some(i => i.code === 'dependency-coverage-incomplete'));
    const report = {
      status: incomplete ? 'incomplete' : affected.length ? 'review' : 'clear-within-scanned-scope',
      results: affected.slice(0, count),
      stats: {
        ...analysis.statistics, invalid_facts: inv.invalid.length,
        unsupported_notes: inv.unsupported.length, inventory_incomplete: inv.incomplete,
        matched_review_facts: affected.length, returned: Math.min(affected.length, count),
        output_truncated: affected.length > count,
      },
      changed_paths: analysis.changedPaths.slice(0, 12),
      note: 'Read-only, opt-in static cross-language reverse impact scoped to cited sources. .NET symbol resolution, PHP autoload, Python dynamic imports and unknown coverage require review. No automatic memory edit or semantic verification.',
      ...(opts.explain ? normalizeMemoryFindings([
        ...affected.flatMap(row => row.issues.map(issue => ({ ...issue, location: row.location }))),
        ...(incomplete ? [{ code: 'scan-incomplete', location: 'memory/topics' }] : []),
      ], { facts: new Map(inv.facts.map(row => [row.location, row])) }) : {}),
    };
    const text = emitLimited(report, cap(root, opts));
    if (opts.json) process.stdout.write(text);
    else {
      const parsed = JSON.parse(text);
      process.stdout.write('DEPENDENCY IMPACT: ' + parsed.status + '; review=' +
        parsed.stats.matched_review_facts + '; scanned=' +
        parsed.stats.analyzedFacts + '\n' +
        parsed.results.map(x => '- ' + x.location + ': ' +
          x.issues.map(i => i.code + ' ' + (i.chain?.join(' -> ') ?? i.dependency)).join('; ')
        ).join('\n') + '\n');
    }
    return report.status === 'clear-within-scanned-scope' ? 0 : 1;
  }

  if (command === 'health') { const r = health(root, opts); process.stdout.write(r.text); return r.code; }
  if (command === 'doctor') { const r = doctor(root, opts); process.stdout.write(r.text); return r.code; }
  if (['migration-plan', 'migration-apply', 'migration-restore-preview', 'migration-restore-apply'].includes(command)) {
    const options = { plan: opts.plan, snapshot: opts.snapshot, expect: opts.expect,
      reviewed: Boolean(opts.reviewed) };
    const result = command === 'migration-plan' || command === 'migration-restore-preview'
      ? transactionPreview(root, options) : transactionApply(root, options);
    process.stdout.write(emitLimited(result, cap(root, opts)));
    return 0;
  }
  if (command === 'migration-transaction-inspect' || command === 'migration-recover') {
    const result = command === 'migration-transaction-inspect'
      ? transactionInspect(root, opts.id)
      : transactionRecover(root, { id: opts.id, reviewed: Boolean(opts.reviewed) });
    process.stdout.write(emitLimited(result, cap(root, opts)));
    return 0;
  }
  if (command === 'canonical-preview' || command === 'canonical-apply') {
    const details = { file: opts.file, contentFile: opts['content-file'],
      expect: opts.expect, reviewed: Boolean(opts.reviewed) };
    const result = command === 'canonical-preview'
      ? canonicalPreview(root, details) : canonicalApply(root, details);
    process.stdout.write(emitLimited(result, cap(root, opts)));
    return 0;
  }
  if (['coordination-claim','coordination-status','coordination-release'].includes(command)) {
    const r=coordinate(root,command,{task:opts.task,actor:opts.actor,expectedHead:opts['expect-head'],expect:opts.expect,maxBytes:cap(root,opts)});
    process.stdout.write(r.text);return r.code;
  }
  if (['learning-propose','learning-list','learning-read','learning-review'].includes(command)) {
    const common={task:opts.task,actor:opts.actor,id:opts.id,expectedHead:opts['expect-head'],contentFile:opts['content-file'],decision:opts.decision,reviewed:Boolean(opts.reviewed),maxBytes:cap(root,opts)};
    const handler={'learning-propose':learningPropose,'learning-list':learningList,'learning-read':learningRead,'learning-review':learningReview}[command];
    const r=handler(root,common);process.stdout.write(r.text);return r.code;
  }
  if (command === 'handoff-publish') {
    const r = handoffPublish(root, { task: opts.task, actor: opts.actor,
      message: opts.message, expectedHead: opts['expect-head'], maxBytes: cap(root, opts) });
    process.stdout.write(r.text); return r.code;
  }
  if (command === 'handoff-list') {
    const r = handoffList(root, { task: opts.task, maxBytes: cap(root, opts) });
    process.stdout.write(r.text); return r.code;
  }
  if (command === 'handoff-read') {
    const r = handoffRead(root, { task: opts.task, id: opts.id, maxBytes: cap(root, opts) });
    process.stdout.write(r.text); return r.code;
  }
  if (command === 'migration-audit') {
    const r = migrationAudit(root, cap(root, opts));
    process.stdout.write(r.text); return r.code;
  }
  if (command === 'migration-backup') {
    const r = migrationBackup(root, { expect: opts.expect, apply: Boolean(opts.apply), maxBytes: cap(root, opts) });
    process.stdout.write(r.text); return r.code;
  }
  if (command === 'migration-inspect') {
    const r = migrationInspect(root, { snapshot: opts.snapshot, maxBytes: cap(root, opts) });
    process.stdout.write(r.text); return r.code;
  }
  if (command === 'task-end-review') {
    const r = taskEndReview(root, { json: Boolean(opts.json), maxBytes: cap(root, opts) });
    process.stdout.write(r.text);
    return r.code;
  }
  if (command === 'session-check') {
    const r = sessionCheck(root, { json: Boolean(opts.json), maxBytes: cap(root, opts), deps: Boolean(opts.deps), explain: Boolean(opts.explain), semantic: Boolean(opts.semantic), cache: Boolean(opts.cache), query: opts.query, verifyLimit: opts['verify-limit'] === undefined ? undefined : Number(opts['verify-limit']), sourceLimit: opts['source-limit'] === undefined ? undefined : Number(opts['source-limit']), verifyMs: opts['verify-ms'] === undefined ? undefined : Number(opts['verify-ms']), maxGitCalls: opts['max-git-calls'] === undefined ? undefined : Number(opts['max-git-calls']), maxSourceBytes: opts['max-source-bytes'] === undefined ? undefined : Number(opts['max-source-bytes']), maxSourceFiles: opts['max-source-files'] === undefined ? undefined : Number(opts['max-source-files']), batch: Boolean(opts['batch-git']) });
    process.stdout.write(r.text);
    return r.code;
  }
  if (command === 'sync') { const r = sync(root, opts); process.stdout.write(r.text); return r.code; }
  throw Error('unsupported command: ' + command);
}
// Context slicing consumes streamed stdin and is intentionally dispatched
// outside the project-root CLI parser; it never accesses memory or Git.
if (process.argv[2] === 'memory-maintain') {
  process.exitCode = maintenanceCli(process.argv.slice(3));
} else if (process.argv[2] === 'usage-report') {
  usageReport(process.argv.slice(3)).then(code => { process.exitCode = code; });
} else if (process.argv[2] === 'session-totals') {
  sessionTotals(process.argv.slice(3)).then(code => { process.exitCode = code; });
} else if (process.argv[2] === 'context-pressure') {
  contextPressure(process.argv.slice(3)).then(code => { process.exitCode = code; });
} else if (['ctx-slice', 'context-slice'].includes(process.argv[2])) {
  sliceContext(process.argv.slice(3)).then(code => { process.exitCode = code; })
    .catch(error => {
      process.stderr.write('ERROR: ' + error.message + '\n'); process.exitCode = 2;
    });
} else if (['reference-scan', 'signatures'].includes(process.argv[2])) {
  // Source discovery is project-CWD scoped, not a Git-memory trust verdict.
  try {
    process.exitCode = process.argv[2] === 'reference-scan'
      ? referenceScan(process.argv.slice(3)) : signatures(process.argv.slice(3));
  } catch (error) {
    process.stderr.write('ERROR: ' + error.message + '\n');
    process.exitCode = 2;
  }
} else {
  try { process.exitCode = main(); }
  catch (error) { process.stderr.write('ERROR: ' + error.message + '\n'); process.exitCode = 2; }
}
