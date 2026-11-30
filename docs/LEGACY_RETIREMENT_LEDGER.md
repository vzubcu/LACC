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
