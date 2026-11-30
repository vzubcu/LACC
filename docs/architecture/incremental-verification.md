# Incremental memory verification (LACC-02/03)

**Proposed, not implemented.** At the planning baseline session-check examines at most 64 facts in inventory order and explicitly reports incomplete coverage. The existing verifier uses synchronous Git calls and within-run memoization. Keep the current verifier as differential oracle initially.

## LACC-02 — bounded scheduling

Separate inventory, relevance ordering, evidence checks and reporting. Preserve current default behavior until compatibility tests pass. Offer an explicit task-scoped query and configurable upper bounds for facts, files, bytes, subprocesses and wall time; stable tie-breaks and an injectable monotonic clock. Maintain observed/eligible/checked/withheld counts and reasons. Distinguish full, scoped and incomplete results; a scoped result cannot assert whole-memory health. Continuations, if added, are bound to inventory digest and snapshot evidence; changed inputs invalidate them.

## LACC-03 — batch evidence

Group literal source paths by checked revision and index/worktree snapshot; deduplicate revisions and use bounded Git batches with NUL-safe parsing. Keep index and worktree verification separate, including assume-unchanged/skip-worktree, rename, deletion and untracked files. Preserve canonical path, symlink refusal, permissions and exact existing trust decisions. No shell interpolation. Per-process memoization first; cross-run cache only as opt-in private acceleration after proof that mutable state, tampering, replacement, config/object format changes and races cannot bypass fresh evidence. HEAD alone is not a safe cache key. Recheck relevant snapshot/evidence after scanning; inconsistent or unavailable evidence is review-required, not a verified result. Never trust mtime alone or silently reuse a previous healthy verdict.

## Acceptance

Use synthetic fixtures with 10/100/1000 facts, repeated and unique sources, historical revisions, staged/dirty/untracked/deleted/renamed paths, assume-unchanged, missing Git, timeout, large/invalid UTF-8, symlink and concurrent edits. Compare eligibility, freshness, findings and exit behavior to the existing oracle for the same full scope; scoped outputs cannot promote any fact the oracle withholds. Record subprocess count, wall time, memory use, bytes and checked counts; report cold/warm separately. Require a measured reduction in subprocesses for shared-source cases, no trust regression, deterministic ordering and hard budget behavior on native Windows/Linux/macOS. Record thresholds and fixtures before benchmarking, including unfavorable cases. No token-saving inference from faster Git.

Roll out additive flags first. Revert to the current verifier if differential parity fails. See [roadmap](../../ROADMAP.md) and [validation gate](../VALIDATION_GATE.md).
