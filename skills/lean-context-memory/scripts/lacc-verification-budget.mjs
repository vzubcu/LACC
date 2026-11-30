// Optional direct-evidence guard. No persistent cache or filesystem lock.
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { git } from './lacc-core.mjs';

export class VerificationStopped extends Error {
  constructor(reason) { super(reason); this.reason = reason; }
}
function integer(value, fallback, min, max, name) {
  const n = value ?? fallback;
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw Error(name + ' must be an integer ' + min + '..' + max);
  return n;
}
function identity(stat) {
  return [stat.dev, stat.ino, stat.mode, stat.size, stat.mtimeNs, stat.ctimeNs].join(':');
}
function snapshot(file) {
  try {
    const stat = fs.lstatSync(file, { bigint: true });
    return { identity: identity(stat), regular: stat.isFile() };
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}
export function createVerificationBudget(options, { clock = () => performance.now(), run = git } = {}) {
  const { verifyMs, maxGitCalls, maxSourceBytes, maxSourceFiles } = options;
  if ([verifyMs,maxGitCalls,maxSourceBytes,maxSourceFiles].every(x => x === undefined)) return null;
  const limits = {
    milliseconds: integer(verifyMs, 30000, 1, 120000, '--verify-ms'),
    git_calls: integer(maxGitCalls, 512, 1, 8192, '--max-git-calls'),
    source_bytes: integer(maxSourceBytes, 16777216, 1, 67108864, '--max-source-bytes'),
    source_reads: integer(maxSourceFiles, 256, 1, 4096, '--max-source-files'),
  };
  const start = clock();
  const used = { git_calls: 0, source_bytes: 0, source_reads: 0 };
  const observed = new Map();
  let head = null;
  const stop = reason => { throw new VerificationStopped(reason); };
  const check = () => { if (clock() - start >= limits.milliseconds) stop('time-budget'); };
  function runGit(root, args, opts = {}) {
    check();
    if (used.git_calls >= limits.git_calls) stop('git-call-budget');
    used.git_calls++;
    const timeout = Math.max(1, Math.min(opts.timeout ?? 30000, Math.floor(limits.milliseconds - (clock() - start))));
    let result;
    try { result = run(root, args, { ...opts, timeout }); }
    catch (error) {
      if (/Git command timed out/.test(error.message)) stop('git-timeout');
      throw error;
    }
    check();
    return result;
  }
  function track(file) {
    check();
    const state = snapshot(file);
    if (state && !state.regular) stop('evidence-not-regular');
    const key = state?.identity ?? null;
    if (observed.has(file) && observed.get(file) !== key) stop('evidence-changed-during-check');
    observed.set(file, key);
    return key;
  }
  function readSource(file) {
    check();
    if (used.source_reads >= limits.source_reads) stop('source-file-budget');
    const before = track(file);
    if (before === null) stop('evidence-changed-during-check');
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
    try {
      const stat = fs.fstatSync(fd, { bigint: true });
      if (!stat.isFile() || identity(stat) !== before) stop('evidence-changed-during-check');
      if (stat.size > BigInt(limits.source_bytes - used.source_bytes)) stop('source-byte-budget');
      const data = Buffer.alloc(Number(stat.size));
      used.source_reads++;
      let offset = 0;
      while (offset < data.length) {
        check();
        const n = fs.readSync(fd, data, offset, data.length - offset, null);
        if (!n) stop('evidence-changed-during-check');
        offset += n; used.source_bytes += n;
      }
      if (identity(fs.fstatSync(fd, { bigint: true })) !== before) stop('evidence-changed-during-check');
      if (track(file) !== before) stop('evidence-changed-during-check');
      check();
      return data;
    } finally { fs.closeSync(fd); }
  }
  function begin(root) {
    const h = runGit(root, ['rev-parse','--verify','HEAD']);
    if (!h.ok) return;
    head = h.stdout.toString('utf8').trim();
    const idx = runGit(root, ['rev-parse','--git-path','index']);
    if (!idx.ok) stop('index-snapshot-unavailable');
    const value = idx.stdout.toString('utf8').replace(/\r?\n$/, '');
    if (!value || value.includes('\0')) stop('index-snapshot-unavailable');
    track(path.resolve(root, value));
  }
  function finish(root) {
    if (head !== null) {
      const h = runGit(root, ['rev-parse','--verify','HEAD']);
      if (!h.ok || h.stdout.toString('utf8').trim() !== head) stop('evidence-changed-during-check');
    }
    for (const file of observed.keys()) track(file);
    check();
  }
  return { runGit, readSource, check, begin, finish, track,
    report: () => ({ limits, used: { ...used, elapsed_ms: Math.round(Math.max(0,clock()-start)) } }) };
}
