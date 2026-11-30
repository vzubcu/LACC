# Workflow reuse, memory export and metrics candidates

## LTE-08 fixture review receipts
Commands: workflow propose --file PLAN --catalog CATALOG --policy POLICY --name NAME; workflow review with the same options plus --expect PLAN_DIGEST --decision accept-fixture|reject; workflow verify --file PLAN --catalog CATALOG --policy POLICY --receipt RECEIPT. Run accepts optional --receipt to verify the same reviewed fixture plan. Receipt binds canonical plan/policy/catalog digest and decision. Operator persists explicitly if desired; no automatic writes, authenticated review, live permission or durable audit journal. Explicit registry store/list now available; see consolidated-contracts.md. To roll back, select an earlier plan/catalog/policy and reverify its receipt. A changed digest requires new review.

## LTE-09 optional explicit export
memory inspect --contract CONTRACT --context CONTEXT. Validates compatible lacc.integration.v1 and complete ready lacc.context.v1 exports; returns metadata only, never raw fact or HOT content. Explicit memory context selection is a separate command described in consolidated-contracts.md. No CLI invocation, source re-verification, cross-project inference or memory mutation. On fallback or input error continue independently. Operator must separately authorize access to the export and verify its provenance and relevant sources. No dependency on memory skill.

## LTE-11 measurement
metrics compare --file FILE consumes lte.metrics.v1 source operator-reported-host-usage. Exactly four arms per pair: baseline,memory,lte,both, distinct sessions, same model, fixture, config and cold/warm cohort; quality pass/fail/unverified. Input/output/cached input tokens, model requests, MCP calls and elapsedMs are nonnegative integers or null. Configuration identifier must identify equivalent host settings and rates; no credential data. Median of paired percentage reductions per cohort; no reduction if quality fails, measurement missing or baseline zero. Operator reports are not independently verified. Cost and live savings not established.

Offline benchmark: node benchmarks/lte/fixture-benchmark.mjs (repository checkout). On Linux container Node 22.16.0, 1000 tools: 460144 snapshot bytes, 1168 search bytes for 5 results. 10000 synthetic rows: 278900 raw result bytes, 522 result envelope bytes, exact count 5000. These are different representations of synthetic data; no token or cost savings claim, no live network/host measurement.

Eight new tests, 42/42 isolated LTE tests passed. Native/installer/host acceptance, real SDK connector, persistent authenticated workflow registry, real host A/B trials, write execution and arbitrary-code isolation remain pending.
