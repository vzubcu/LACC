# LACC roadmap

**Planning baseline:** 2026-11-30, `485ac0d1fcb0759dea5aa69cf6db53d8ff32bfd0`. **Published skill:** lean-context-memory v3.2; integrated public distribution, acceptance incomplete. Future version numbers are tentative. [Release status](docs/RELEASE_STATUS.md) is the evidence ledger; [changelog](CHANGELOG.md) records changes.

This is the canonical forward plan. The [previous detailed roadmap at its exact SHA](https://github.com/vzubcu/LACC/blob/485ac0d1fcb0759dea5aa69cf6db53d8ff32bfd0/ROADMAP.md) remains the historical record of BF, UR, RD, CR, ML and earlier P0–P3 work. Its branch and test statements describe earlier checkpoints, not the current distribution. No previous acceptance requirement is waived.

## Delivery sequence

| ID | Scope | Dependencies | Exit criteria |
|---|---|---|---|
| LACC-01 | Architecture and roadmap consolidation | — | Review documentation, preserve old milestones and evidence, no runtime change |
| LACC-02 | Incremental memory verification (02a/02b authored, validation pending) | 01 | Bounded coverage, stable ordering, task relevance, no false healthy result, measured baseline |
| LACC-03 | Batched Git provenance (03a/03b authored, validation pending) | 02 | Differential trust parity, fewer subprocesses on fixed fixtures, fail closed on races/timeouts |
| LACC-04 | Universal Runtime 4.0 (16 historical executable mappings; M5e Node-only checkout and validation authored; execution and parity pending) | 02–03 | UR-4 M1–M5, BF-7/8, RD-5/CR-5 and native host acceptance and historical assertion review |
| LACC-05 | Unified context engine (05a composition candidate authored) | 02–04 | Strict serialized byte budget, one invocation, withheld findings, no implicit writes |
| LACC-06 | Intelligent retrieval (06a optional BM25 candidate authored) | 05 | Labeled retrieval study, lexical baseline, no trust regression, optional semantic candidates |
| LACC-07 | Benchmark engine (07a retrieval evaluator and Node usage tools authored) | 04–06 | Complete paired usage and independent quality evidence; publish limitations and negative results |
| LACC-08 | Continuous learning (08a candidate/review store authored) | 05–07 | ML-1 acceptance, reviewed candidate promotion, contradiction correction, dedup and rollback |
| LACC-09 | Multi-agent coordination (09a advisory task ownership authored) | 08 | Cooperative CAS/handoffs, task ownership, crash recovery, conflict disclosure |
| LACC-10 | Skill ecosystem (10a optional integration contract and independent example authored) | 04, 05, 08–09 | Independent skill installation and versioned optional integration; no mandatory service |

Initial candidates for all ten directions are integrated; acceptance and remaining implementation scope are tracked separately in [issue #72](https://github.com/vzubcu/LACC/issues/72). The owner authorized public preview distribution before local testing. This does not close any outstanding gate. Collect performance baseline evidence before LACC-02 and begin the real-host A/B pilot as soon as feasible; do not wait for LACC-07 to design it. LACC-04 comprises multiple small PRs, not a single rewrite. Tentative release families: stability 3.3, universal runtime 4.0, context/retrieval 4.1, learning 4.2, coordination 4.3, ecosystem 5.0; never assign a version just because code is merged.

## Second skill — Lean Tool Execution (LTE)

Planned independent skill `lean-tool-execution`. [Architecture, security model, acceptance and LTE-00–12 roadmap](docs/architecture/lean-tool-execution.md). LTE-00 design authored; LTE-01 offline capability/router foundation and LTE-02 local catalog discovery, and LTE-03–05 deterministic fixture engine implemented candidates. Isolated LTE-01–05 tests 27/27 passed on Linux container Node 22.16.0; full native and installer acceptance pending. First milestone is a deterministic offline workflow runner, followed by explicitly authorized read-only MCP integration. Native host tool search/code mode is preferred when available. No arbitrary-code sandbox claim, implicit network access or automatic credential reuse. Existing memory acceptance gates remain open.

## Carry-forward obligations

| Existing track | Current code scope (at baseline) | Remaining work / destination |
|---|---|---|
| BF-1–8 | Node init/sync, slice, reference/signature adapters, installer and acceptance tooling; legacy files retained in Git history only | BF-7 same-SHA native matrix, BF-8 controlled deprecation, exact AST limitations; 04 |
| UR-4 M0–M5 | Inventory of 18 historical legacy scripts; 16 candidate mappings, 0 executable mapping gaps, 2 library reviews | Full differential parity, compact/revalidate, context pressure, usage/session totals, dependency/signature parity and legacy tests; 04 |
| P0/P1 freshness | Git verifier, health/doctor/search, bounded session-check and instructions | 64-fact cap, budgets, incremental coverage, batch Git and actual host behavior; 02–04 |
| Legacy migration | Audit/backup/inspect, CAS, transaction preview/apply/restore/recovery | Lossless recovery, fault injection, noncooperating-editor limits, reviewed maintenance; 04/09 |
| RD-1–5 | Revision-scoped graph, static JS/TS, .NET/PHP/Python adapters, literal aliases and private parse-token cache | RD-5 acceptance, historical edges, unknown/dynamic coverage, optional compiler/LSP and JVM/Go/Rust research; 04/06/09 |
| CR-1–5 incl. CR-3B | Normalized findings, evidence chains, advisory bridges, answer draft audit, grouped agent-seen markers | Real generated answer acceptance, relevant warnings, no delivery inference, privacy/adversarial checks; 04/05 |
| ML-1–3 | Task-end review inventory and agent instructions | Post-fix ML-1 native/host check, semantic overlap and retrieval relevance (ML-2), persistence and economics (ML-3); 04/06–08 |
| Multi-agent | Immutable handoffs and reviewed canonical CAS/journaled operations | Cooperative concurrency, crash recovery, task coordination; 09 |
| Measurement | Legacy importers, synthetic fixtures and pilot protocol | Current model/skill A/B, cold/warm and maintenance costs; 07 |
| Catalog | Memory skill and experimental LTE-01 manifest on develop | LTE-00–12, CS-Cart, .NET, security and GDPR skills; 10 |

The [universal runtime contract](docs/architecture/universal-runtime-v4.md), [validation gate](docs/VALIDATION_GATE.md), [native runbook](docs/CONSOLIDATED_VALIDATION_RUNBOOK.md) and [previous roadmap](https://github.com/vzubcu/LACC/blob/485ac0d1fcb0759dea5aa69cf6db53d8ff32bfd0/ROADMAP.md) retain detailed acceptance criteria. Historical test results do not certify newer SHAs.

## Engineering contracts

- [Architecture and trust boundaries](docs/ARCHITECTURE.md)
- [Incremental verification and batch Git](docs/architecture/incremental-verification.md)
- [Context engine and retrieval](docs/architecture/context-engine.md)
- [Learning engine](docs/architecture/learning-engine.md)
- [Optional skill integration](docs/architecture/skill-integration.md)
- [Measurement plan](benchmarks/README.md)

## Non-negotiable constraints

Git freshness is not semantic truth. Current verified source/tests outrank memory; incomplete evidence remains review-required. Default operations are local, bounded, read-only, and portable across native Windows, Linux and macOS. No implicit network, model service, compiler installation or memory mutation. No automatic fact promotion, skill rewriting or deletion. Preserve existing fact format, user instructions and recovery bytes. Explicit reviewed writes use existing CAS/transaction controls; noncooperating writers and multi-file visibility are not magically solved.

Use separate branches (no worktrees required), reviewed PRs to develop and `[skip ci]`. Do not change .github or intentionally consume hosted Actions minutes. Follow the [development workflow](docs/DEVELOPMENT_WORKFLOW.md). The 2026-11-30 early distribution exception is not a general waiver. Certified releases require same-SHA native matrix and real host responses, recorded failures/skips and owner approval. No savings claim without complete matched real-agent data and quality checks.

Status vocabulary: planned; authored/implemented; locally validated (scope and SHA); pilot reported; partial; certified (all applicable gates). Record exact source SHA and environment for every validation claim.

LTE-06a connected-client embedding candidate authored; mock-client validation 7/7. Standalone transport integration, SDK pinning and live acceptance remain pending. LTE-07 live write dispatch disabled by design, not implemented.

LTE-08a portable fixture review receipts, LTE-09a explicit memory export compatibility, LTE-11a paired reported metrics and offline byte/quality benchmark implemented candidates. 42 isolated LTE tests passed; no independent host token/cost evidence. Persistent authenticated registry, real host integration, LTE-10 isolated code, live write dispatch and LTE-12 native acceptance remain open.

## LTE current acceptance

[Consolidated LTE acceptance ledger](docs/architecture/lte-acceptance.md). LTE-07a synthetic write-safety, LTE-08b explicit local receipt registry, LTE-09b bounded memory candidate selection and LTE-12a standalone demo/installer assertions implemented. 51 isolated tests passed. Actual SDK transport, live writes, authenticated review, real isolated code, host A/B pilot and native/release gates remain open; no stage is certified merely by implementation.

LTE-06b: explicit SDK v1/v2 request bridge and discovery capture authored; nine isolated mock bridge tests passed. Actual SDK smoke harness authored, execution/pinning/transport/host acceptance remain pending. No new mandatory dependencies or live write path.

## Enterprise LTE-13–22

LTE-13 actual SDK execution remains gated on reviewed installed dependency. LTE-14 persistent synthetic journal, LTE-15 bounded schema constraints, LTE-18 session fixture-cache library, LTE-19 advisory routing, LTE-21 regression decision implemented candidates. Seven isolated library tests PASS. LTE-16 dynamic/conditional calls, LTE-17 parallel MCP, LTE-20 advanced privacy and LTE-22 genuine isolation remain open. No production live writes.

LTE-16 fixture dynamic arguments/lazy conditional selection, LTE-17 bounded sequential fixture batching, LTE-20 optional strict output string allowlist implemented candidates. Four isolated graph tests PASS; integrated/native tests pending. Live parallel calls and actual live dynamic review deferred until transport and authorization evidence. LTE-22 remains a separately validated external/native isolation track, not an unsafe local sandbox.
