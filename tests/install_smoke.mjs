#!/usr/bin/env node
// BF-5 opt-in installer smoke: no Bash/WSL/Python or command-shell execution.
// Uses pinned skills@1.7.4 in an isolated, disposable project only.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { classifyPinnedInstallerFailure, resolveWindowsSystemProxy, proxyConfigurationDiagnostics, windowsSystemProxyChildEnv } from './installer_smoke_support.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AGENTS = { codex: '.agents', 'claude-code': '.claude',
  'gemini-cli': '.agents', roo: '.roo' };
const MAX_LOG = 1800;
const MAX_SUBPROC = 210000;
class InstallerPrerequisiteUnavailable extends Error {
  constructor(reason) { super(reason); this.name = 'InstallerPrerequisiteUnavailable'; }
}
function nodeSupported() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  return major > 22 || major === 22 && minor >= 20;
}
function npxJs() {
  const bin = path.dirname(process.execPath);
  const npmParent = process.env.npm_execpath
    ? path.dirname(process.env.npm_execpath) : null;
  const paths = [
    process.env.LACC_NPX_CLI,
    path.join(bin, 'node_modules/npm/bin/npx-cli.js'),
    path.resolve(bin, '../lib/node_modules/npm/bin/npx-cli.js'),
    path.resolve(bin, '../node_modules/npm/bin/npx-cli.js'),
    npmParent && path.join(npmParent, 'npx-cli.js'),
  ].filter(Boolean);
  // POSIX package managers often install npx as a symlink to npx-cli.js.
  // Resolve the executable target, but never launch a shell shim.
  for (const directory of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!directory) continue;
    paths.push(path.join(directory, 'npx'));
    paths.push(path.join(directory, 'npx-cli.js'));
  }
  for (const candidate of paths) {
    try {
      const resolved = fs.realpathSync(candidate);
      if (path.basename(resolved) === 'npx-cli.js' &&
          fs.statSync(resolved).isFile()) return resolved;
    } catch { /* candidate unavailable */ }
  }
  return null;
}
function run(label, bin, args, cwd, timeout = MAX_SUBPROC, customEnv = process.env) {
  const result = spawnSync(bin, args, {
    cwd, encoding: 'utf8', windowsHide: true, timeout,
    maxBuffer: 4 * 1024 * 1024,
    env: { ...customEnv, DISABLE_TELEMETRY: '1',
      DO_NOT_TRACK: '1', CI: '1', PYTHONDONTWRITEBYTECODE: '1',
      GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' },
  });
  if (result.error || result.status !== 0) {
    if (label.startsWith('pinned installer ')) {
      const unavailable = classifyPinnedInstallerFailure(result);
      if (unavailable) throw new InstallerPrerequisiteUnavailable(unavailable);
    }
    throw Error(label + ' failed (exit=' + result.status +
      ', error=' + (result.error?.code ?? 'none') + '): ' +
      String(result.stderr || result.stdout || '').slice(-MAX_LOG));
  }
  return result;
}
function check(condition, explanation) { if (!condition) throw Error(explanation); }
function relativeFiles(dir) {
  const found = [];
  function visit(sub) {
    for (const item of fs.readdirSync(path.join(dir, sub), { withFileTypes: true })) {
      const rel = path.join(sub, item.name);
      if (item.isSymbolicLink()) throw Error('refusing symlinked file in skill payload: ' + rel);
      if (item.isDirectory()) visit(rel);
      else if (item.isFile()) found.push(rel);
    }
  }
  visit('');
  return found.sort();
}
function compareInstalled(src, installed) {
  check(fs.existsSync(installed), 'missing installed skill: ' + installed);
  const expected = relativeFiles(src).filter(p =>
    !p.split(path.sep).includes('__pycache__') && !p.endsWith('.pyc'));
  const actual = relativeFiles(installed);
  check(JSON.stringify(expected) === JSON.stringify(actual),
    'installed skill file inventory differs from source');
  for (const name of expected) {
    const source = fs.readFileSync(path.join(src, name));
    const copied = fs.readFileSync(path.join(installed, name));
    check(source.equals(copied), 'installed skill bytes differ for ' + name);
  }
}
function verifyRuntime(installed, cwd) {
  check(!relativeFiles(installed).some(name => /\.(?:py|sh|pyc)$/i.test(name)), 'legacy executable included in Node-only installed payload');
  const cli = path.join(installed, 'scripts/lacc.mjs');
  run('help', process.execPath, [cli, '--help'], cwd, 10000);
  run('capabilities', process.execPath, [cli, 'capabilities'], cwd, 10000);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc-install-init-'));
  try {
    run('init', process.execPath, [cli, 'init', root, '--agent', 'all'], root, 15000);
    const state = path.join(root, 'memory/ACTIVE_STATE.md');
    check(fs.readFileSync(state, 'utf8').includes('UNSYNCED'),
      'bootstrap must leave unverified memory checkpoint UNSYNCED');
    fs.appendFileSync(state, '\nUser handoff: preserve me.\n');
    run('re-init', process.execPath, [cli, 'init', root, '--agent', 'all'], root, 15000);
    check(fs.readFileSync(state, 'utf8').includes('User handoff: preserve me.'),
      'repeat bootstrap overwrote user memory');
    check(fs.existsSync(path.join(root, 'AGENTS.md')), 'Codex bridge missing');
    check(fs.existsSync(path.join(root, 'CLAUDE.md')), 'Claude bridge missing');
    check(fs.existsSync(path.join(root, 'GEMINI.md')), 'Gemini bridge missing');
    check(fs.existsSync(path.join(root, '.roo/rules/lean-context-memory.md')),
      'Roo bridge missing');
    run('read', process.execPath, [cli, 'read', root], root, 15000);
    const health = run('health', process.execPath, [cli, 'health', root, '--json'],
      root, 15000);
    const verdict = JSON.parse(health.stdout);
    check(['healthy', 'review'].includes(verdict.status),
      'health must return a meaningful, non-fabricated verdict');
    run('context slice', process.execPath, [cli, 'ctx-slice', state, '10'], root, 15000);
    run('signature help', process.execPath, [cli, 'signatures', '--help'], root);
    run('reference help', process.execPath, [cli, 'reference-scan', '--help'], root);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
function verifyLteRuntime(installed, cwd) {
  const cli = path.join(installed, 'scripts/lte.mjs');
  const cap = JSON.parse(run('LTE capabilities', process.execPath, [cli, 'capabilities', '--json'], cwd, 10000).stdout);
  check(cap.schema === 'lte.capabilities.v1' && cap.policy.network === false &&
    cap.policy.externalCalls === false && cap.acceptance.host === 'UNVERIFIED', 'LTE capability contract invalid');
  const route = JSON.parse(run('LTE route', process.execPath, [cli, 'route', '--tool-count', '2', '--result-bytes', '1024'], cwd, 10000).stdout);
  check(route.schema === 'lte.route.v1' && route.authorizationGranted === false &&
    route.executionAvailable === false, 'LTE route must be advisory');
  const demo = JSON.parse(run('LTE independent demo', process.execPath, [cli, 'demo'], cwd, 10000).stdout);
  check(demo.schema === 'lte.demo.v1' && demo.status === 'complete' &&
    demo.result.output.value === 5000 && demo.result.externalCalls === 0,
    'LTE installed fixture demo invalid');
}
function offlineLocalCopySmoke(source, skills) {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc-offline-install-'));
  try {
    for (const agentFolder of new Set(Object.values(AGENTS))) {
      for (const skill of skills) {
        const origin = path.join(source, 'skills', skill);
        const installed = path.join(target, agentFolder, 'skills', skill);
        // Never follow a linked skill file or directory during local copy.
        const files = relativeFiles(origin);
        check(files.length > 0, 'empty local skill source: ' + skill);
        fs.mkdirSync(path.dirname(installed), { recursive: true });
        fs.cpSync(origin, installed, {
          recursive: true, force: false, errorOnExist: true,
          filter: candidate => {
            const parts = path.relative(origin, candidate).split(path.sep);
            return !parts.includes('__pycache__') && !candidate.endsWith('.pyc');
          },
        });
        compareInstalled(origin, installed);
        if (skill === 'lean-context-memory') verifyRuntime(installed, target);
        if (skill === 'lean-tool-execution') verifyLteRuntime(installed, target);
      }
    }
    console.log('PASS: offline local-copy fixture; ' + skills.length +
      ' skills; all agents; external pinned installer NOT_VERIFIED');
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
}
function usage() {
  console.log('Usage: node tests/install_smoke.mjs [--source LOCAL_REPO] [--remote-source GITHUB_TREE_URL] [--copy-only] [--offline-local] [--windows-system-proxy] [--prefer-windows-system-proxy] [--proxy-diagnostics]\\n' +
    '--offline-local validates local copy/runtime only; external installer is NOT_VERIFIED.\\n' +
    '--windows-system-proxy discovers proxy unless explicitly configured.\\n' +
    '--prefer-windows-system-proxy overrides npm child proxy settings for this run only.\\n' +
    '--proxy-diagnostics prints redacted configuration sources; no registry access.\\n' +
    'Default: opt-in network install of pinned skills@1.7.4 into disposable temp projects.');
}
function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--help')) { usage(); return 0; }
  const sourceIndex = argv.indexOf('--source');
  if (sourceIndex >= 0 && (!argv[sourceIndex + 1] ||
      argv[sourceIndex + 1].startsWith('--'))) throw Error('missing --source value');
  const source = path.resolve(sourceIndex < 0 ? ROOT : argv[sourceIndex + 1]);
  const args = [...argv];
  if (sourceIndex >= 0) args.splice(sourceIndex, 2);
  const remoteIndex=args.indexOf('--remote-source');
  const remote=remoteIndex<0?null:args[remoteIndex+1];
  if(remoteIndex>=0){
    if(!remote||!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/tree\/[a-f0-9]{40}$/.test(remote))throw Error('remote source must be an exact GitHub tree SHA URL');
    args.splice(remoteIndex,2);
  }
  const copyOnly = args.includes('--copy-only');
  if (copyOnly) args.splice(args.indexOf('--copy-only'), 1);
  const offlineLocal = args.includes('--offline-local');
  if (offlineLocal) args.splice(args.indexOf('--offline-local'), 1);
  const windowsProxy = args.includes('--windows-system-proxy');
  if (windowsProxy) args.splice(args.indexOf('--windows-system-proxy'), 1);
  const preferWindowsProxy = args.includes('--prefer-windows-system-proxy');
  if (preferWindowsProxy) args.splice(args.indexOf('--prefer-windows-system-proxy'), 1);
  if (windowsProxy && preferWindowsProxy)
    throw Error('choose one Windows proxy mode');
  const proxyDiagnostics = args.includes('--proxy-diagnostics');
  if (proxyDiagnostics) args.splice(args.indexOf('--proxy-diagnostics'), 1);
  if (remote && (offlineLocal || proxyDiagnostics)) throw Error('remote source requires external installer validation');
  if (proxyDiagnostics && (offlineLocal || windowsProxy || preferWindowsProxy || copyOnly))
    throw Error('--proxy-diagnostics cannot be combined with installer options');
  if (offlineLocal && (windowsProxy || preferWindowsProxy))
    throw Error('--offline-local cannot use Windows proxy options');
  if ((windowsProxy || preferWindowsProxy) && process.platform !== 'win32')
    throw Error('Windows proxy flags require Windows');
  if (args.length) throw Error('unsupported options: ' + args.join(' '));
  if (proxyDiagnostics) {
    // Read-only, zero network, never expose URLs/credentials or change npmrc.
    console.log(JSON.stringify(proxyConfigurationDiagnostics(), null, 2));
    return 0;
  }
  if (!offlineLocal && !nodeSupported()) {
    console.log('UNVERIFIED: Node 22.20+ required for pinned installer');
    return 3;
  }
  // Offline validation requires neither npm nor access to the registry.
  const npx = offlineLocal ? null : npxJs();
  if (!offlineLocal && !npx) {
    console.log('UNVERIFIED: npx-cli.js unavailable; do not invoke shell wrappers');
    return 3;
  }
  if(remote){
    const revision=spawnSync('git',['-C',source,'rev-parse','--verify','HEAD'],{encoding:'utf8',timeout:15000,windowsHide:true});
    const status=spawnSync('git',['-C',source,'status','--porcelain=v1','--untracked-files=all'],{encoding:'utf8',timeout:15000,windowsHide:true});
    check(revision.status===0 && revision.stdout.trim()===remote.split('/').at(-1) && status.status===0 && !status.stdout.trim(),'remote SHA must match clean local catalog');
  }
  const skillsDir = path.join(source, 'skills');
  check(fs.statSync(skillsDir).isDirectory(), 'local skill catalog missing');
  const skills = fs.readdirSync(skillsDir).filter(name => {
    try { return fs.statSync(path.join(skillsDir, name, 'SKILL.md')).isFile(); }
    catch { return false; }
  });
  check(skills.length > 0, 'no skill manifests');
  if (offlineLocal) {
    offlineLocalCopySmoke(source, skills);
    return 0;
  }
  let npmEnv = process.env;
  if (windowsProxy || preferWindowsProxy) {
    const detected = resolveWindowsSystemProxy({
      inspectEvenIfConfigured: preferWindowsProxy,
    });
    console.log('Windows proxy discovery: ' + detected.status);
    if (preferWindowsProxy) {
      if (detected.status !== 'discovered')
        throw new InstallerPrerequisiteUnavailable('windows-system-proxy-' + detected.status);
      npmEnv = windowsSystemProxyChildEnv(process.env, detected);
      console.log('Proxy precedence: Windows system proxy for isolated npm child');
    } else if (detected.status === 'discovered') {
      npmEnv = { ...process.env,
        HTTPS_PROXY: detected.proxyUrl, HTTP_PROXY: detected.proxyUrl };
    }
    // Neither mode supplies SSO credentials; a 407 can still persist.
  }
  const modes = copyOnly ? ['copy'] : ['copy', 'link'];
  let incompleteLink = false;
  for (const mode of modes) {
    const target = fs.mkdtempSync(path.join(os.tmpdir(), 'lacc-install-smoke-'));
    try {
      const cmd = [npx, '--yes', 'skills@1.7.4', 'add', remote ?? source, '--skill',
        '*', '--agent', ...Object.keys(AGENTS), '-y',
        ...(mode === 'copy' ? ['--copy'] : [])];
      try {
        run('pinned installer ' + mode, process.execPath, cmd, target, MAX_SUBPROC, npmEnv);
      } catch (error) {
        if (mode === 'link' && process.platform === 'win32' &&
          /EPERM|EACCES|privilege|symlink/i.test(error.message)) {
          console.log('UNVERIFIED: link mode blocked by Windows symlink privileges');
          incompleteLink = true;
          continue;
        }
        throw error;
      }
      for (const [agent, folder] of Object.entries(AGENTS))
        for (const skill of skills) {
          const installed = path.join(target, folder, 'skills', skill);
          compareInstalled(path.join(skillsDir, skill), installed);
          if (skill === 'lean-context-memory') verifyRuntime(installed, target);
        if (skill === 'lean-tool-execution') verifyLteRuntime(installed, target);
        }
      console.log('PASS: ' + mode + ' mode; ' + skills.length + ' skills; all agents');
    } finally {
      fs.rmSync(target, { recursive: true, force: true });
    }
  }
  return incompleteLink ? 3 : 0;
}
try { process.exitCode = main(); }
catch (error) {
  if (error instanceof InstallerPrerequisiteUnavailable) {
    process.stderr.write('UNVERIFIED: pinned installer prerequisite blocked: ' +
      error.message + '; inspect corporate proxy/registry policy.\n');
    process.exitCode = 3;
  } else {
    process.stderr.write('FAIL: ' + error.message + '\n');
    process.exitCode = 1;
  }
}
