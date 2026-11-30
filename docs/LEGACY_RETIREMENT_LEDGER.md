# M5b legacy test retirement ledger

The machine-readable inventory is [legacy-test-inventory.json](../tests/fixtures/legacy-test-inventory.json).
It records **135 named test methods across 12 Python suites**. The related
Node suite lists identify candidate coverage, not independently reviewed
assertion-by-assertion equivalence. Every family remains UNVERIFIED for retirement.
The existing Python tests are preserved and run only in the opt-in legacy
scope. The new Node cases are authored, not executed on the integrated candidate.

## Explicit known gaps / compatibility decisions

- Exact Python AST is unavailable; strict requests fail closed, never silently
  claim equivalent syntax coverage. Retain the historical baseline for review.
- The old health JSON error payload and Node stderr/exit-2 behavior differ;
  document or reconcile before asserting command-line compatibility.
- Review full legacy search relevance fixture, bounded diagnostics, exact
  command quoting and interruption cleanup, source-change during apply,
  POSIX permission preservation, session reuse and provider accounting cases.
- Confirm all individual assertions or document an explicit accepted behavior
  change; do not infer equivalence from the existence of a similarly named test.
- Native Windows/Linux/macOS Node and installer runs, explicit legacy POSIX
  differential checks, real agent responses and security checks remain open.

The physical package is Node-only on the M5b candidate; the repository keeps
the archived implementation and the test oracle for now. Final archival
deletion is gated on reviewed evidence. Use the exact candidate SHA and
preserve the previous public rollback SHA.

## M5c write-safety and regression candidates

Added source mutation after the first transaction replacement, cooperative CAS/transaction lock exclusion, mode preservation under restrictive umask, cross-topic compaction, hidden worktree drift, the legacy labeled top-five retrieval fixture, cross-pair session reuse, zero token denominators and terminal provider usage/cost cases. POSIX permission bits are explicitly restored on newly created files. All updated cooperating writers share the migration lock; older clients or noncooperating editors are not made atomic by this protocol. Full integrated and native runs remain pending. Historical test methods remain inventoried, not waived.

## M5d acceptance tooling

The active Node-only native matrix has a separate aggregator, `tests/aggregate_node_only.mjs`. It validates exact candidate SHA, all selected suite counts, clean checkouts, native platform labels and installer results. It reports operator-supplied evidence only and never passes legacy acceptance or the release gate. Four isolated synthetic-report tests passed on Linux container Node 22.16.0; this is not an installer or native matrix result. Full candidate checkout remains unavailable in the execution environment. Collect the actual consolidated reports before any final archive retirement.
