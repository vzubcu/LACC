#!/usr/bin/env node
// Node-only declaration candidates. Exact Python AST is unavailable;
// strict callers fail closed rather than invoking another runtime.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEC = new TextDecoder('utf-8', { fatal: true });
const utf8 = s => Buffer.byteLength(s, 'utf8');
const MAX_FILE = 1024 * 1024;
const OTHER = /^\s*(?:(?:export|default|async|public|protected|private|static|abstract|final|override)\s+)*(?:class|interface|type|enum|function|fn|struct|trait|impl|namespace|module|func)\b/;
const PY = /^\s*(?:async\s+def|def|class)\s+\w+/;
function numberFlag(raw, label, minimum, maximum) {
  if (!/^[0-9]+$/.test(raw ?? '')) throw Error(label + ' requires an integer');
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < minimum || n > maximum)
    throw Error(label + ' must be ' + minimum + '..' + maximum);
  return n;
}
function argsParse(argv) {
  const out = { file: null, limit: 80, maxBytes: 5000,
    requireAst: false, noPython: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') return { help: true };
    if (arg === '--limit') out.limit = numberFlag(argv[++i], arg, 1, 500);
    else if (arg === '--max-bytes') out.maxBytes = numberFlag(argv[++i], arg, 512, MAX_FILE);
    else if (arg === '--require-ast') out.requireAst = true;
    else if (arg === '--no-python') out.noPython = true;
    else if (arg.startsWith('--')) throw Error('unknown option: ' + arg);
    else if (!out.file) out.file = arg;
    else throw Error('too many filenames');
  }
  if (!out.file) throw Error('Usage: signatures <file> [--limit N] [--max-bytes N] [--require-ast]');
  if (out.requireAst && out.noPython) throw Error('--require-ast conflicts with --no-python');
  return out;
}
function safeFile(root, file) {
  const resolved = path.resolve(root, file);
  const rel = path.relative(root, resolved);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel))
    throw Error('file must be inside the project');
  let cursor = root;
  for (const part of rel.split(path.sep)) {
    cursor = path.join(cursor, part);
    if (fs.lstatSync(cursor).isSymbolicLink()) throw Error('unsafe symlink path');
  }
  if (!fs.statSync(resolved).isFile()) throw Error('file is not a regular local path');
  if (fs.statSync(resolved).size > MAX_FILE)
    throw Error('file exceeds 1 MiB; inspect targeted ranges');
  return resolved;
}
function formatHeuristic(bytes, file, opts, pythonFallback) {
  const source = DEC.decode(bytes);
  const lines = source.split(/\r\n|\r|\n/);
  const numbers = [];
  const pattern = pythonFallback ? PY : OTHER;
  for (let i = 0; i < lines.length; i++)
    if (pattern.test(lines[i])) numbers.push(i + 1);
  let result = pythonFallback
    ? 'Heuristic Python declarations; AST unavailable; syntax, decorators and nested semantics unverified\n'
    : 'Heuristic declaration candidates; methods and dynamic definitions may be missing\n';
  let shown = 0;
  for (const number of numbers.slice(0, opts.limit)) {
    const line = number + ': ' + lines[number - 1].trim() + '\n';
    if (utf8(result + line) > opts.maxBytes - 120) break;
    result += line; shown++;
  }
  result += 'Coverage: ' + shown + '/' + numbers.length + ' declarations' +
    (shown < numbers.length ? '; TRUNCATED\n' : '\n');
  if (utf8(result) > opts.maxBytes) throw Error('output exceeded max-bytes');
  return result;
}
export function signatures(argv, { cwd = process.cwd(),
  stdout = process.stdout, stderr = process.stderr } = {}) {
  let opts;
  try { opts = argsParse(argv); }
  catch (e) { stderr.write('ERROR: ' + e.message + '\n'); return 2; }
  if (opts.help) {
    stdout.write('Usage: signatures <file> [--limit N] [--max-bytes N] [--require-ast] [--no-python]\n' +
      'Node-only declaration candidates. Exact Python AST is unavailable; --require-ast fails closed.\n');
    return 0;
  }
  try {
    const root = path.resolve(cwd);
    const abs = safeFile(root, opts.file);
    const isPython = path.extname(abs).toLowerCase() === '.py';
    if (opts.requireAst && !isPython) throw Error('--require-ast accepts Python files only');
    const bytes = fs.readFileSync(abs);
    if (opts.requireAst) throw Error('Python AST is unavailable in the Node-only runtime');
    stdout.write(formatHeuristic(bytes, abs, opts, isPython));
    return 0;
  } catch (e) {
    stderr.write('ERROR: ' + e.message + '\n'); return 2;
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  process.exitCode = signatures(process.argv.slice(2));
