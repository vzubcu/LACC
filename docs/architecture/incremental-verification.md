# Incremental memory verification (LACC-02/03)

**LACC-02a authored; native validation pending.** The remaining scheduling budgets, measured baseline, race controls and batch verifier are not implemented. At the planning baseline session-check examines at most 64 facts in inventory order and explicitly reports incomplete coverage. The existing verifier uses synchronous Git calls and within-run memoization. Keep the current verifier as differential oracle initially.

## LACC-02 — bounded scheduling

Separate inventory, relevance ordering, evidence checks and reporting. Preserve current default behavior until compatibility tests pass. Offer an explicit task-scoped query and configurable upper bounds for facts, files, bytes, subprocesses and wall time; stable tie-breaks and an injectable monotonic clock. Maintain observed/eligible/checked/withheld counts and reasons. Distinguish full, scoped and incomplete results; a scoped result cannot assert whole-memory health. Continuations, if added, are bound to inventory digest and snapshot evidence; changed inputs invalidate them.

## LACC-03 — batch evidence

Group literal source paths by checked revision and index/worktree snapshot; deduplicate revisions and use bounded Git batches with NUL-safe parsing. Keep index and worktree verification separate, including assume-unchanged/skip-worktree, rename, deletion and untracked files. Preserve canonical path, symlink refusal, permissions and exact existing trust decisions. No shell interpolation. Per-process memoization first; cross-run cache only as opt-in private acceleration after proof that mutable state, tampering, replacement, config/object format changes and races cannot bypass fresh evidence. HEAD alone is not a safe cache key. Recheck relevant snapshot/evidence after scanning; inconsistent or unavailable evidence is review-required, not a verified result. Never trust mtime alone or silently reuse a previous healthy verdict.

## Acceptance

Use synthetic fixtures with 10/100/1000 facts, repeated and unique sources, historical revisions, staged/dirty/untracked/deleted/renamed paths, assume-unchanged, missing Git, timeout, large/invalid UTF-8, symlink and concurrent edits. Compare eligibility, freshness, findings and exit behavior to the existing oracle for the same full scope; scoped outputs cannot promote any fact the oracle withholds. Record subprocess count, wall time, memory use, bytes and checked counts; report cold/warm separately. Require a measured reduction in subprocesses for shared-source cases, no trust regression, deterministic ordering and hard budget behavior on native Windows/Linux/macOS. Record thresholds and fixtures before benchmarking, including unfavorable cases. No token-saving inference from faster Git.

Roll out additive flags first. Revert to the current verifier if differential parity fails. See [roadmap](../../ROADMAP.md) and [validation gate](../VALIDATION_GATE.md).

## LACC-02a additive CLI (implementation pending acceptance)

```sh
node <skill_dir>/scripts/lacc.mjs session-check . --json --verify-limit 100
node <skill_dir>/scripts/lacc.mjs session-check . --json --query "payment ledger" --verify-limit 20 --source-limit 100
```

Default invocation keeps 64 facts and existing JSON fields. Explicit flags add a verification coverage object. Query scope only checks matching facts, stable relevance ties preserve inventory order, and even a zero-match or all-match task scope is incomplete for whole-memory health. Source limits count cited references, not distinct files or subprocesses; a fact is never partially checked. The default source-reference limit applies only with explicit scheduling flags. The existing 1000-fact bounded inventory now checks whether later topics contain excess facts. No persistence or cross-run cache. A Git failure remains a failure, not a positive result. Wall time, Git-call budgets, hard filesystem byte budgets, race handling and performance measurements remain outstanding; do not confuse source-reference limits with those controls.

## LACC-02b direct-evidence resource guard (authored, acceptance pending)

Opt in with any of `--verify-ms` (1–120000, default 30000), `--max-git-calls` (1–8192, default 512), `--max-source-bytes` (1–67108864, default 16 MiB) or `--max-source-files` (1–4096, default 256). Counts include checkpoint Git invocations and final HEAD checks; source reads count actual worktree reads, not historical/index paths. The guard caps bytes allocated for source hashing and passes remaining time to each Git subprocess. On exhaustion or detected evidence instability it discards the checked set, reports incomplete and returns nonzero. Resource flags reject --deps until indirect verification can share the same budgets. Default calls remain unchanged.

Snapshot checks compare HEAD, index metadata and observed hashed files before/after; they are best-effort race detection, not an atomic snapshot, proof against adversarial concurrent edits, or a replacement for fresh verification. Synchronous filesystem calls, inventory and report generation are not hard-preemptible; the time bound is cooperative. Git output, HOT/topic reads and dependency scans are not included in the source-byte cap. No persistent trust cache. Native tests and measured baseline remain outstanding.

## LACC-03a metadata batches (authored, acceptance pending)

`session-check . --json --batch-git` explicitly opts into metadata batching and enables the LACC-02b guard. Eligible root-relative literal paths are grouped per verified revision and chunked at 64 paths / 8192 estimated argument bytes. NUL-delimited index/history records are grouped by exact path; unexpected/invalid output, path aliases/overlaps, nested Git directory and singleton chunks fall back to the original per-source commands. Staged comparison and worktree hashing retain the same oracle, including Git attributes/filter behavior. No object-ID substitution, persistent trust cache or cross-revision index reuse. Compare against guarded non-batch mode; direct-only, default unchanged. The source stability checks remain best effort. Native differential and benchmark runs are still required; subprocess savings are expected for distinct-source cases, not asserted as measurements. Full batch parity, cross-revision optimization, indirect evidence budgets and broader race handling remain open.

## LACC-03b — cross-revision index reuse (authored)

An invocation now queries eligible index paths as a union across historical revisions. Historical entries remain keyed by revision/path; content hashing remains unchanged. Case aliases and overlapping paths are excluded globally, not merely within one revision. Unexpected output falls back to the existing verifier. No reuse across invocations, no persistence, no stronger race or semantic guarantee. Native and full CLI differential acceptance and measured performance remain pending.
