# Universal Runtime 4.0 — migration contract and acceptance

**Status:** UR-4/M0 inventory and differential tooling reconciled for develop integration, after BF-1..BF-7 and ML-1. Executable validation pending.
**NOT IMPLEMENTED:** Node replacements for remaining Python/Bash functionality.
**NOT VERIFIED:** full parity, regression compatibility, native Windows/Linux/macOS and
release readiness. Do not remove the legacy runtime yet.

## Decision

LACC aims for a single **Node.js 22+ + Git** runtime with no mandatory
Python, Bash, WSL, PowerShell, external process daemon or compiler during
normal skill operation. Git remains necessary to verify source provenance.
A developer may optionally run Python/Bash during the *migration only* as
the frozen behavioral baseline; it does not become an end-user requirement.

This is a **strangler migration, not a rewrite**: legacy entrypoints remain
unchanged while new Node replacements are built and proven against them.
The migration must never convert untrusted memory to trusted memory,
change an output budget silently, or weaken safety to make tests green.

## Scope inventory (machine checked)

The authoritative list is
[`tests/fixtures/universal-runtime-v4-inventory.json`](../../tests/fixtures/universal-runtime-v4-inventory.json).
The Node test `tests/test_universal_runtime_inventory.mjs` fails if a
shipped `.py` / `.sh` legacy script is missing from the list or if an
unverified candidate is asserted to have completed parity.

At the reconciled source baseline `develop@48e0b47c` (historical baseline `cc4bc0b`):

- **5 Bash scripts:** `init-memory.sh`, `sync-memory.sh`,
  `ast-skeleton.sh`, `dep-graph.sh`, `ctx-slice.sh`.
- **11 executable Python tools:** context-pressure, ctx_slice, dep_graph,
  memory-doctor, memory-health, memory-maintain, memory-read, memory-search,
  session-totals, signatures and usage-report.
- **2 Python libraries:** `memory_common.py` and `usage_providers.py`.
- **12 candidate script mappings (UNVERIFIED):** `init`, `sync`, `doctor`, `health`, `read`, `search`, plus Bash/Python pairs for `ctx-slice`, `reference-scan` and `signatures`. These are candidate alternatives, not parity evidence. Python AST still requires optional Python for exact parsing. `reference-scan` is not `dependency-impact`.
- **4 remaining tool gaps:** context pressure, reviewed compact/revalidate in `memory-maintain`, session totals, and usage report imports. The existing Node transaction/CAS commands do not by themselves prove legacy maintenance parity.
- **2 libraries require review** for implicit path/encoding, Git, source
  and API-provider behavior even if no executable is exposed.

The inventory covers **runtime scripts** in the skill. Legacy Python
tests and installer smoke are separate **acceptance surfaces** and must
also be ported without deleting their assertions.

## M0 — freeze evidence, not behavior

1. Preserve an exact SHA of the source implementation under test.
   This inventory records the reconciled develop baseline `48e0b47c3abda65e1bf612d5e434d12981219104`. The historical PR #40 corrections are superseded by PR #46; old test evidence does not validate this snapshot.
2. Maintain the manifest and explicit classifications:
   `candidate-unverified`, `missing`, `library-review`. No entry
   is marked parity-verified in M0.
3. Run inventory test locally with `node --test tests/test_universal_runtime_inventory.mjs`.
4. Run **opt-in** differential fixture:
   `node tests/run_universal_runtime_diff.mjs`.
   Requires Node 22+, Git and Python 3.9+ available *only on the test host*.
   It creates a disposable Git fixture outside the checkout, runs the existing
   Node and Python read/health implementations and writes a private
   `report.json` under the OS temp directory. Reports compare exact
   stdout bytes for read; selected structured health status/findings and
   exit codes for health. Differences are `NOT_PARITY` (exit 1), missing
   runtime or setup errors are `UNVERIFIED` (exit 2), and matches are
   **partial** evidence only (never release eligibility).
   Report only hashes/byte lengths, not actual remembered source text.
5. Review the result; if any mismatch is found, add a red/green
   regression fixture before modifying either implementation.

## M1–M5 implementation sequence

| Milestone | Target | Acceptance before advancing |
|---|---|---|
| M1 | Close Node memory read/health/search/sync/init and doctor semantic gaps | Differential exit/output/write/permission/source-trust parity, malformed facts and historical Git revisions |
| M2 | Port `compact` and explicit reviewed `revalidate` | Review preconditions, digest CAS, multi-file safety, no unapproved writes, rollback fixtures |
| M3 | Port legacy `dep_graph`, signature extraction, slicing, context pressure | Literal symbol/signal coverage, Python AST equivalence, bounded UTF-8 streams, no source execution |
| M4 | Port usage/token reporting, API provider normalization and session totals | Exact reported token counts, costs, final-response checks, missing-usage fail closed |
| M5 | Port legacy tests and installer; cut over docs and remove dependencies | Full native OS matrix, installer smoke, negative security tests and real agent answers; no regression |

## Required parity dimensions

For **the same Git fixture and bytes**, compare at least:
- command arguments and defaults, stdout/stderr/JSON schema, exit status,
  deterministic ordering, truncation semantics and byte/time limits;
- memory file contents before/after, modified and created paths,
  user-authored instruction preservation and transaction failure recovery;
- Git worktree/index state, missing commits, assume-unchanged files,
  source ref paths, dirty/staged/untracked changes and history boundaries;
- shell quoting and injection, Unicode/CRLF/surrogates, symlinks,
  path traversal, ambiguous metadata, secrets, input overflows and
  missing executables;
- usage evidence source, token totals, A/B cohort rules and providers;
- actual agent output (Codex, Claude, Gemini, Roo), not merely a CLI
  assertion that a warning was constructed.

**No broad regex-based replacement for Python `ast` is accepted as
automatically equivalent**. A platform-neutral parser or an explicit,
conservative incomplete result needs feature-specific acceptance.
No optional external compiler may be silently installed or executed.

## Promotion / rollback

- Develop new code only in a **separate feature branch and PR**.
  Keep legacy files intact and do not promote runtime changes to `main` before acceptance.
- Preserve existing legacy implementations until each replacement is
  independently reviewed and validated. Do not weaken legacy tests or
  convert blocked Bash tests into PASS.
- For each migration slice, record red/green differential reports and
  independently executed native Windows, Linux and macOS results.
  Windows Docker/WSL is *not* native macOS evidence.
- Final deletion of `.sh` and `.py` requires zero uncovered legacy
  behaviors, clean full regression/security results, installed-skill
  smoke on all three OSes, documented compatibility impact, a
  rehearsed rollback and owner approval.
- Until then the user-facing project remains LACC v3.2,
  with UR-4 strictly experimental.

## UR-4 M3 context-pressure candidate

Node `context-pressure` is authored with explicit measurements or explicit Codex JSONL input, bounded at 64 MiB / 1 MiB per line / 100000 records, safe integer counts, no auto-compaction, no trace discovery. This changes the current inventory to 13 unverified candidates and 3 gaps (historical M0 counts above remain historical). Python is retained; precise parity including rounding, bounds, native dispatch and host behavior remains pending. The Node trace limits and safe-integer range intentionally reject inputs the legacy tool may accept.

## UR-4 M4 session-totals candidate

Node `session-totals BASELINE.jsonl OPTIMIZED.jsonl --json` compares complete matched reported totals, rejects duplicated sessions, mismatched metadata, unsafe integers and missing attempts, and withholds all savings percentages when any quality check fails or is unverified. Shared explicit JSONL bounds apply. Inventory now has 14 unverified candidates and 2 gaps; provider-specific usage imports and reviewed maintenance remain outstanding. Retain legacy Python and record precise differential/rounding/native acceptance separately.

## UR-4 M4 usage-report candidate

Node `usage-report` supports compare, capture-api (four final provider formats), capture-codex and capture-codex-exec. Bounded explicit JSONL, safe integers, strict cohort grouping, reported usage and quality gating; no network or provider SDK. Mixed cohorts, unpriced cache-write tokens, incomplete Codex boundaries and missing metrics fail closed. This is not proof a trace contains all external/delegated requests; review capture completeness independently. Current inventory: 15 unverified candidates, one missing tool (reviewed maintenance), two legacy libraries under review. Keep the legacy implementations pending differential and native acceptance.

## UR-4 M2 reviewed memory-maintain candidate

Node `memory-maintain compact|revalidate` previews without writing. Apply requires explicit `--reviewed --apply --expect` from the same digest; revalidation also requires an explicitly selected topic/line and fresh Git source checks. It stages private proposals and reuses the recoverable transaction engine, including an internal evidence callback before each replacement and before completion. Compact removes only matching valid fact lines outside fences; other bytes and review states are preserved. No automatic cleanup, semantic proof or atomic cross-file visibility. Stricter Git, safe path, conflict and size requirements differ from legacy; keep Python. Inventory now has 16 unverified candidates and two library reviews, zero missing executable mappings, not zero gaps in parity or release acceptance.

## UR-4 M5a — active Node-only cutover candidate

Default capabilities and signatures no longer probe or spawn Python. Exact AST requests fail closed (explicit compatibility change); original AST baseline remains available only in the legacy test scope. The consolidated runner defaults to Node-only; `--node-only` and `--bash-free` are aliases, `--legacy` explicitly requests the previous differential scope. A local Node PASS is not legacy parity or release certification. The source-trust assertions are retained in a separate Node-only suite, and historical cross-runtime assertions remain intact. The existing legacy acceptance matrix stays strict. Remaining parity, test migration, native acceptance and physical removal are not waived.

## UR-4 M5b — Node-only installed payload candidate

Move the original 18 Bash/Python scripts, with their original blob IDs and Git modes, to `legacy/ur4/scripts`, outside the installable skill. The archive has no `SKILL.md`. The inventory rejects unexpected legacy executables in the active skill, archive byte drift, and missing command mappings. Explicit legacy Python bootstrap tests stage a disposable overlay with current Node files; the original source baseline remains pinned. Node and compatibility installer smoke both reject legacy files in the installed payload. New Node regression cases cover Git mode-only/literal-path/multi-revision provenance, HOT/index/encoding, fenced facts, input-proxy traces and signature line numbers. This is physical isolation, not final archival deletion or full parity certification. The `--legacy` test scope remains available; exact AST equivalence and remaining per-case review are unresolved.
