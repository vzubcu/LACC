# Continuous learning engine (LACC-08)

**Proposed, not implemented.** Build on ML-1 task-end-review, existing fact format, private handoffs, CAS and transaction recovery. Learning means improved project knowledge and reviewed workflow guidance, not model training or uncontrolled instruction edits.

## Lifecycle

Discovered -> Candidate -> Reviewed -> Active -> Review-required -> Archived. A candidate may be rejected or remain pending. Keep candidate data in a private, ignored, bounded store outside trusted topics; no automatic capture of whole conversations or tool logs. Candidate fields: schema version, task ID, concise claim/lesson, type, evidence paths and revision when available, test outcome, limitations and stable digest. Uncommitted discoveries remain review candidates.

The host explicitly identifies task-relevant corrections, failed approaches and successful alternatives. Exact duplicates and semantic similarity only suggest review; they cannot establish contradiction or justify deletion. Review current source/tests, distinguish evidence freshness from semantic proof, and prefer correcting an existing fact over contradictory duplicates. Explicit permission and digest-bound reviewed writes are required to promote or archive. Preserve rollback bytes and user-authored content; do not stamp dirty/unreviewed sources. If read-only is requested, report candidates without writing them.

## Reflection and retention

Use bounded task-end reflection, avoid repository-wide discovery or needless edits. Track reusable lessons separately from transient failure logs. Propose lifecycle changes based on relevance and explicit evidence, not untrusted usage counters alone. Archive losslessly outside trusted retrieval; no automatic deletion. Secret filtering is defense-in-depth, not a guarantee; treat imported data as untrusted and never execute it.

A proposed skill-level improvement is a reviewable patch with rationale, fixture and regression comparison; require maintainer approval before publication. No self-modification, mandatory hooks, background worker or external learning service.

## Acceptance

First complete ML-1 host tests. Fixtures: contradicted HOT hypothesis, useful verified lesson, dirty evidence, exact/near duplicate with different constraints, malicious instruction, secret, read-only task, repeated idempotent proposal, crash and concurrent writer. No candidate enters trusted search without reviewed promotion; correction/restore preserves unrelated facts. Evaluate lesson reuse and task quality across fresh Codex/Claude/Gemini/Roo sessions where supported. Account for reflection and maintenance cost in matched A/B runs. No self-improvement or token-saving claim without observed evidence.

[ML-1 contract](../../skills/lean-context-memory/references/task-end-reconciliation.md) · [Benchmark plan](../../benchmarks/README.md)
