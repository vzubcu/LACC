# LTE candidate acceptance — not release certification

Develop now contains offline implementation plus experimental read-only embedding, synthetic write state machine, receipt registry, optional memory exports and metrics. Do not label every roadmap milestone complete.

| Stage | Current evidence | Remaining acceptance |
|---|---|---|
| 00–05 | Designed and implemented bounded offline core; isolated fixtures | Full repository regression, native matrix, broader transform/schema/policy tests; no general DLP |
| 06 | Injected-client library, SDK v1/v2 bridge and 9 isolated bridge mock tests; actual SDK smoke authored | Execute real SDK smoke with independently reviewed pinned dependency/lockfile; verify ingress, auth, negotiated protocol, real v2 and host tests |
| 07 | Synthetic review/expiry/replay/unknown-effect state machine | Trusted approval UI, durable journal, real non-destructive writes and upstream idempotency; no live writes until independently validated |
| 08 | Explicit local digest-addressed fixture receipt registry | Real authenticated review, multi-writer and crash recovery acceptance; no automatic promotion |
| 09 | Explicit compatible export inspection and bounded candidate selection | Same-project actual LACC export and native host integration; no canonical writes |
| 10 | Advisory native routing, fail closed without verified isolation | Actual native/isolated-code adapter, no unsafe substitute |
| 11 | Offline byte/quality fixture and paired reported metrics | Real quality-matched four-arm usage/cost trials; no measured token savings |
| 12 | Standalone copy demo; installer smoke extended (not run) | Clean same-SHA full test/installer reports Windows/Linux/macOS; independent and combined installation; host/security gates and owner-approved promotion |

## Reproducible checks
From a clean develop checkout:
- node tests/run_consolidated.mjs --installer
- node benchmarks/lte/fixture-benchmark.mjs
- node skills/lean-tool-execution/scripts/lte.mjs demo

Current isolated result 51/51 on Linux Node 22.16.0. No full checkout, pinned installer or real host claim. DNS access to GitHub/npm registry unavailable in development container. Do not modify hosted workflow or run hosted CI for this gate. Record actual SHA, tool versions, exit codes, platform and failure logs. Existing memory runtime retirement gates remain separate and open.

The byte benchmark uses synthetic data and correct output oracle, not an LLM benchmark. Report all four matched arms and quality, cold/warm separately. Never convert bytes into tokens or make a universal reduction claim.

## LTE-06b evidence

Nine isolated SDK bridge tests passed on Linux Node 22.16.0 (mock SDKs). Previous 51-test evidence is historical; the full suite at the new SHA has not run. Catalog capture regression and actual SDK v1 in-memory smoke are authored, not executed. See [bridge contract](../../skills/lean-tool-execution/references/sdk-bridge.md). No changes to memory runtime or hosted validation. Real writes and sandbox remain disabled.

## Enterprise foundation

LTE-14/15/18/19/21 candidates: seven isolated library tests passed on Node 22.16.0; engine and CLI integration not executed. Persistent simulation is not a live approval journal; fixture cache is not a live cache; adaptive advice is not a scheduler. Actual SDK validation, dynamic/conditional calls, parallel live reads, advanced privacy, real sandbox, native and full-suite acceptance remain pending. See skill references/enterprise-foundation.md.

## LTE-16/17/20 fixture extensions

Four isolated graph and disclosure tests passed on Linux Node 22.16.0. The integrated engine regression is authored and not executed. Dynamic/conditional/batch execution is fixture-only; no live parallel dispatch. Strict allowlisted string values add a deterministic output guard, not general DLP. Native matrix, actual SDK and isolation remain open.
