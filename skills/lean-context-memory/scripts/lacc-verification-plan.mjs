// Read-only scheduling; evidence is always checked by the shared verifier.
import { relevance, utf8, words } from './lacc-core.mjs';

export const VERIFY_CAP = 64;
export const MAX_VERIFY_FACTS = 1000;
export const MAX_SOURCE_REFS = 4096;

export function planVerification(inv, { query, verifyLimit, sourceLimit } = {}) {
  const explicit = query !== undefined || verifyLimit !== undefined || sourceLimit !== undefined;
  const limit = verifyLimit ?? VERIFY_CAP;
  const maxSources = sourceLimit ?? MAX_SOURCE_REFS;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_VERIFY_FACTS)
    throw Error('--verify-limit must be an integer 1..1000');
  if (!Number.isSafeInteger(maxSources) || maxSources < 1 || maxSources > MAX_SOURCE_REFS)
    throw Error('--source-limit must be an integer 1..4096');
  if (query !== undefined && (typeof query !== 'string' || utf8(query) > 256 || !words(query).size))
    throw Error('--query requires meaningful terms, max 256 bytes');
  const eligible = query === undefined ? inv.facts :
    inv.facts.map((row, i) => ({ row, i, score: relevance(query, row) }))
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i)
      .map(x => x.row);
  const facts = [];
  let refs = 0;
  const reasons = [];
  if (inv.incomplete) reasons.push('inventory-incomplete');
  if (query !== undefined) reasons.push('task-scoped');
  for (const row of eligible) {
    if (facts.length >= limit) { reasons.push('fact-budget'); break; }
    // Whole facts only: never verify a prefix of their cited sources.
    // Preserve legacy behavior without explicit scheduling flags.
    if (explicit && refs + row.sources.length > maxSources) {
      reasons.push('source-reference-budget'); break;
    }
    facts.push(row);
    refs += row.sources.length;
  }
  const incomplete = reasons.length > 0 || facts.length !== inv.facts.length;
  return { facts, incomplete, coverage: explicit ? {
    scope: query === undefined ? 'whole-memory' : 'task',
    observed: inv.facts.length, eligible: eligible.length,
    checked: facts.length, withheld_observed: inv.facts.length - facts.length,
    source_references: refs, fact_limit: limit, source_reference_limit: maxSources,
    inventory_incomplete: inv.incomplete, reasons,
  } : null };
}
