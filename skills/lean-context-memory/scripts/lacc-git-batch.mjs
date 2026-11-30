// Conservative metadata batching. Content hashing remains per source.
const MAX_PATHS = 64;
const MAX_ARGUMENT_BYTES = 8192;
const pathBytes = source => Buffer.byteLength(source,'utf8') + 4;

export function chunkPaths(paths) {
  const chunks = [];
  let chunk = [], bytes = 0;
  for (const source of paths) {
    if (pathBytes(source) > MAX_ARGUMENT_BYTES) continue;
    if (chunk.length >= MAX_PATHS || bytes + pathBytes(source) > MAX_ARGUMENT_BYTES) {
      chunks.push(chunk); chunk=[]; bytes=0;
    }
    chunk.push(source); bytes += pathBytes(source);
  }
  if (chunk.length) chunks.push(chunk);
  return chunks;
}

export function parseBatchEntries(result, paths) {
  if (!result.ok) return null;
  const groups = new Map(paths.map(source => [source, []]));
  let text;
  try { text = new TextDecoder('utf-8',{fatal:true}).decode(result.stdout); }
  catch { return null; }
  if (text && !text.endsWith('\0')) return null;
  for (const entry of text.split('\0').filter(Boolean)) {
    const tab = entry.indexOf('\t');
    if (tab < 0 || !groups.has(entry.slice(tab+1))) return null;
    groups.get(entry.slice(tab+1)).push(entry);
  }
  return groups;
}

// Paths are prevalidated by the caller; only root-relative, non-overlapping
// literal paths are eligible. Ambiguous output returns to the existing oracle.
export function batchMetadata(root, byRevision, runGit, guard = null) {
  const result = new Map();
  if (new Set([...byRevision.values()].flatMap(set => [...set])).size < 2) return result;
  const prefix = runGit(root,['rev-parse','--show-prefix']);
  if (!prefix.ok || prefix.stdout.toString('utf8').replace(/\r?\n$/,'') !== '') return result;
  // Index entries describe the current index, not the historical revision.
  // Build a union only for eligible exact paths, and keep history revision-bound.
  const all = [...new Set([...byRevision.values()].flatMap(set => [...set]))];
  const eligible = new Set(all.filter(source => !/[\\\x00-\x1f\x7f]/.test(source) &&
    !all.some(other => other !== source && (other.toLowerCase() === source.toLowerCase() ||
      other.toLowerCase().startsWith(source.toLowerCase()+'/') ||
      source.toLowerCase().startsWith(other.toLowerCase()+'/')))));
  const indexEntries = new Map();
  for (const chunk of chunkPaths([...eligible])) {
    guard?.check();
    if (chunk.length < 2) continue;
    const index = parseBatchEntries(runGit(root,['ls-files','--stage','-z','--',...chunk]),chunk);
    if (index) for (const source of chunk) indexEntries.set(source,index.get(source));
  }
  for (const [revision, set] of byRevision) {
    const paths = [...set].filter(source => indexEntries.has(source));
    for (const chunk of chunkPaths(paths)) {
      guard?.check();
      const history = parseBatchEntries(runGit(root,['ls-tree','-r','-z','--full-tree',revision,'--',...chunk]),chunk);
      if (!history) continue;
      for (const source of chunk) result.set(revision+'\0'+source,{
        indexEntries:indexEntries.get(source),histEntries:history.get(source)
      });
    }
  }
  return result;
}
