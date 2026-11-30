// UR-4 inventory gate. Static and read-only: no Git, Bash, Python, network
// or project modification. A candidate replacement is NOT proven equivalent.
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'legacy/ur4/scripts/';
const ACTIVE = 'skills/lean-context-memory/scripts/';
const ALLOWED_MIGRATION = new Set(['candidate-unverified', 'missing', 'library-review']);
const ALLOWED_RISKS = new Set(['low', 'medium', 'high', 'critical']);

export function validateUniversalRuntimeInventory(root, data) {
  if (!data || data.schema !== 1 || data.migration_state !== 'RETIRED_FROM_CHECKOUT_UNVERIFIED' ||
      !Array.isArray(data.legacy) || data.legacy.length === 0)
    throw Error('UR-4 inventory schema/state invalid; no migration claim possible');
  if (!/^[a-f0-9]{40}$/.test(data.history_commit ?? '') || data.legacy.length !== 18)
    throw Error('UR-4 missing historical baseline');
  if (fs.existsSync(path.join(root,'legacy','ur4'))) throw Error('UR-4 archived executable directory remains');
  const declared = new Set();
  const counts = { bash: 0, python: 0, candidates: 0, gaps: 0, libraries: 0 };
  for (const entry of data.legacy) {
    if (!entry || typeof entry !== 'object' || typeof entry.path !== 'string' ||
        !/^legacy\/ur4\/scripts\/[a-z0-9_-]+\.(?:sh|py)$/.test(entry.path) ||
        declared.has(entry.path) || !ALLOWED_MIGRATION.has(entry.migration) ||
        !ALLOWED_RISKS.has(entry.risk) ||
        typeof entry.contract !== 'string' || entry.contract.length < 12)
      throw Error('UR-4 malformed, duplicated, or prematurely verified inventory entry');
    if(!/^[a-f0-9]{40}$/.test(entry.baseline_blob??'')) throw Error('UR-4 missing archive baseline blob');
    declared.add(entry.path);
    const runtime = entry.path.endsWith('.sh') ? 'bash' : 'python';
    if (entry.runtime !== runtime || !['wrapper', 'tool', 'library'].includes(entry.role) ||
        (runtime === 'bash' && entry.role !== 'wrapper') ||
        (entry.role === 'library' && entry.migration !== 'library-review') ||
        (entry.migration === 'library-review' && entry.role !== 'library'))
      throw Error('UR-4 legacy language/role/migration mismatch');
    if (entry.migration === 'candidate-unverified') {
      if (typeof entry.node_command !== 'string' ||
          !/^[a-z][a-z-]*$/.test(entry.node_command))
        throw Error('UR-4 missing candidate command');
      counts.candidates++;
    } else if (entry.node_command !== null) {
      throw Error('UR-4 an unported entry may not claim a Node command');
    } else if (entry.migration === 'missing') counts.gaps++;
    else counts.libraries++;
    counts[runtime]++;
  }
  if (counts.bash !== 5 || counts.python !== 13 || counts.candidates !== 16 || counts.libraries !== 2 || counts.gaps !== 0)
    throw Error('UR-4 historical inventory counts changed');
  const active = path.join(root, ...ACTIVE.split('/').filter(Boolean));
  const cli = fs.readFileSync(path.join(active, 'lacc.mjs'), 'utf8');
  function rejectLegacy(directory) {
    for (const entry of fs.readdirSync(directory, {withFileTypes:true})) {
      const full=path.join(directory,entry.name);
      if(entry.isSymbolicLink()) throw Error('UR-4 unexpected symlink in installed payload');
      if(entry.isDirectory()) rejectLegacy(full);
      else if(/\.(?:py|sh|pyc)$/i.test(entry.name)) throw Error('UR-4 legacy executable in installed payload: '+entry.name);
    }
  }
  rejectLegacy(path.join(root,'skills','lean-context-memory'));
  for (const entry of data.legacy.filter(row => row.migration === 'candidate-unverified')) {
    // This proves a CLI dispatch exists, not semantic parity with its predecessor.
    const earlyDispatch = entry.node_command === 'memory-maintain'
      ? cli.includes("process.argv[2] === 'memory-maintain'")
      : entry.node_command === 'usage-report'
      ? cli.includes("process.argv[2] === 'usage-report'")
      : entry.node_command === 'session-totals'
      ? cli.includes("process.argv[2] === 'session-totals'")
      : entry.node_command === 'context-pressure'
      ? cli.includes("process.argv[2] === 'context-pressure'")
      : entry.node_command === 'ctx-slice'
      ? cli.includes("['ctx-slice', 'context-slice'].includes(process.argv[2])")
      : ['reference-scan', 'signatures'].includes(entry.node_command) &&
        cli.includes("['reference-scan', 'signatures'].includes(process.argv[2])");
    if (!cli.includes("command === '" + entry.node_command + "'") && !earlyDispatch)
      throw Error('UR-4 candidate CLI dispatch absent: ' + entry.node_command);
  }
  return { status: 'RETIRED_FROM_CHECKOUT_UNVERIFIED', total: declared.size, ...counts };
}
