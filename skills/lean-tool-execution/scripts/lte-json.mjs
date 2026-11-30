// Bounded local input for LTE. No implicit discovery or network access.
import fs from 'node:fs';
import path from 'node:path';

export class LteError extends Error {}
export const fail = message => { throw new LteError(message); };
// JSON.parse accepts duplicate keys. Reject them before using a document as
// a revisioned snapshot. Scan only after syntax validation, without regex backtracking.
function rejectDuplicateKeys(text) {
  const stack = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i++];
    if (c === '{' || c === '[') {
      if (stack.length >= 25) fail('JSON complexity limit');
      stack.push(c === '{' ? {keys:new Set(), key:true} : null);
    } else if (c === '}' || c === ']') stack.pop();
    else if (c === ',') { if (stack.at(-1)) stack.at(-1).key=true; }
    else if (c === '"') {
      const start = i - 1;
      while (i < text.length) {
        const ch = text[i++];
        if (ch === '\\') i++;
        else if (ch === '"') break;
      }
      const top = stack.at(-1);
      if (top?.key) {
        const key = JSON.parse(text.slice(start,i));
        if (top.keys.has(key)) fail('duplicate JSON key');
        top.keys.add(key); top.key=false;
      }
    }
  }
}
export function parseBoundedJson(bytes, maxBytes = 32768, maxNodes = 10000) {
  if (!Buffer.isBuffer(bytes) || bytes.length > maxBytes) fail('input byte limit');
  let value, text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); value = JSON.parse(text); }
  catch { fail('invalid UTF-8 or JSON'); }
  rejectDuplicateKeys(text);
  let nodes = 0;
  function visit(v, depth) {
    if (++nodes > maxNodes || depth > 24) fail('JSON complexity limit');
    if (typeof v === 'number' && (!Number.isFinite(v) || Number.isInteger(v) && !Number.isSafeInteger(v))) fail('unsupported JSON number');
    if (v && typeof v === 'object') {
      for (const key of Object.keys(v)) {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) fail('unsafe JSON key');
        visit(v[key], depth + 1);
      }
    }
  }
  visit(value, 0);
  return value;
}
export function exactObject(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
export function readLocalJson(root, filename, maxBytes = 32768, maxNodes = 10000) {
  if (typeof filename !== 'string' || !filename || /[\x00-\x1f\x7f]/.test(filename)) fail('invalid input path');
  let fd;
  try {
    const base = fs.realpathSync(root);
    const file = path.resolve(base, filename);
    const relative = path.relative(base, file);
    if (!relative || path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep)) fail('input must be inside project');
    let cursor = base;
    for (const part of relative.split(path.sep)) {
      if (part.includes(':')) fail('unsupported input path');
      cursor = path.join(cursor, part);
      if (fs.lstatSync(cursor).isSymbolicLink()) fail('symlink input refused');
    }
    const before = fs.lstatSync(file);
    if (!before.isFile() || before.size > maxBytes) fail('input must be a bounded regular file');
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.size > maxBytes || opened.dev !== before.dev || opened.ino !== before.ino) fail('input changed before read');
    const bytes = Buffer.alloc(maxBytes + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = fs.readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    const after = fs.fstatSync(fd);
    if (after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || size !== opened.size) fail('input changed during read');
    return parseBoundedJson(bytes.subarray(0, size), maxBytes, maxNodes);
  } catch (error) {
    if (error instanceof LteError) throw error;
    fail('local input unavailable');
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
