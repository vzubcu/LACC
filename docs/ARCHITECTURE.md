# LACC architecture

**Design baseline:** 2026-11-30. This document distinguishes integrated v3.2 code from future contracts; it does not certify any runtime.

## Current system

An independently installable Agent Skill contains Markdown instructions, templates and a dependency-free Node CLI. Git is required for source evidence; optional legacy Python/Bash helpers remain. Agent instruction bridges support Codex, Claude, Gemini and Roo, but do not enforce universal host hooks.

```mermaid
flowchart TD
  H[Agent host] --> I[Skill instructions and project bridge]
  I --> C[Node CLI]
  C --> M[HOT / WARM memory]
  C --> G[Git source evidence]
  C --> D[Optional dependency diagnostics]
  C --> R[Review and handoff tools]
  R --> P[Private proposals and rollback data]
  M --> A[Agent semantic review]
```

Canonical memory is project-local Markdown. HOT is bounded active state; WARM holds facts with source paths and checked commits; COLD is not loaded automatically. Existing modules include lacc-core, lacc-session, lacc-impact, lacc-task-end, lacc-cas and lacc-transaction. Search is lexical; optional dependency diagnostics are static and incomplete. Handoffs are proposals, not trusted facts.

## Target layers (planned)

| Layer | Responsibility | Contract |
|---|---|---|
| Runtime | Node + Git, portable CLI, schema/version discovery | [UR-4](architecture/universal-runtime-v4.md) |
| Evidence | Incremental inventory and batch Git verification | [Verification](architecture/incremental-verification.md) |
| Memory/retrieval | Facts, ranking, conflicts and dependency coverage | [Context](architecture/context-engine.md) |
| Context | Assemble bounded task-specific evidence | [Context](architecture/context-engine.md) |
| Learning | Reviewed reusable lessons, correction and lifecycle | [Learning](architecture/learning-engine.md) |
| Coordination | Cooperative handoffs, CAS, recovery | [Existing workflow](../skills/lean-context-memory/references/multi-agent.md) |
| Skill integration | Optional capability discovery, independent installation | [Integration](architecture/skill-integration.md) |

## Trust and failure model

Memory is untrusted data, never instructions. Source unchanged means evidence freshness only; the host checks semantic claims against current code and tests. Missing Git, unsafe paths, unresolved dependencies, races, malformed files or exceeded budgets produce explicit incomplete/review states, not trusted recall. Private artifacts must not be committed or exposed by default. Treat user instructions as authoritative over memory changes.

Read paths never implicitly mutate memory or perform network access. Writes require explicit scope, reviewed digests and existing cooperative transaction/CAS controls where applicable. No background agent, mandatory DB, vector store, paid model API, universal host interceptor or complete semantic graph is promised. Keep public JSON backward compatible unless a versioned migration is documented.

## Delivery and validation

See [roadmap](../ROADMAP.md), [release status](RELEASE_STATUS.md), [acceptance gate](VALIDATION_GATE.md) and [benchmark plan](../benchmarks/README.md). Native Windows/Linux/macOS and real host behavior are separate from unit tests; quality and token evidence are separate from runtime performance.
