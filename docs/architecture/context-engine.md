# Task context engine and intelligent retrieval (LACC-05/06)

**LACC-05a assembly candidate authored; LACC-06 ranking and full acceptance pending.** Replace repetitive orchestration, not existing trust semantics. The first CLI remains the bundled Node entrypoint; a standalone npm package is not assumed.

Example proposed interface:
```sh
node <skill_dir>/scripts/lacc.mjs context . --query "Implement payment service" --max-bytes 8192 --json
```

## Pipeline

1. Discover capabilities and task scope; run bounded freshness checks using the shared verifier.
2. Select HOT task state and candidate WARM facts, rank by relevance, independently verify source evidence and exclude review-required/conflicting facts from trusted recall.
3. Optionally include bounded code signatures/dependency evidence and previous verified lessons. Unsupported/dynamic relations remain incomplete.
4. Assemble a single versioned result: trusted facts, separately labeled review findings, coverage/limitations, selected provenance, budget and truncation metadata. Preserve material warnings before optional content. Never discard a required uncertainty silently to fit the budget; return an explicit incomplete response if it cannot fit.
5. Agent checks source/tests and discloses material exclusions in its answer, following existing CR-3B guidance. No claimed host delivery.

Use serialized UTF-8 bytes as a deterministic hard ceiling. Model tokens are separate: only label exact counts with the correct tokenizer or host evidence; estimates must be explicitly labeled. Dynamic allocation prioritizes material warnings and task relevance over fixed percentages. No implicit writes, telemetry, remote embeddings, package installation or COLD loading.

## Retrieval

Preserve current lexical ranking as a baseline. Evaluate BM25/field boosts, code identifier segmentation, optional reviewed technical aliases and reranking; no trust bonus for popularity or similarity. Use independently labeled queries from mixed-language projects, held-out splits and frozen snapshots. Optional local embeddings are research only, explicitly enabled, versioned, resource-bounded and never a provenance substitute. Cache candidate features only, not trusted verdicts.

## Acceptance

Verify deterministic ordering, schema/byte limits (including Unicode), malformed inputs, missing Git, stale/withheld facts, unrelated warnings, unknown dependencies and zero unexpected writes. Compare against the multi-command baseline on the same task and budget: subprocess count, output bytes and latency. Evaluate Recall@k, Precision@k, MRR, stale exposure and independently checked task quality against lexical baseline; pre-register target thresholds before study. No stale or conflicted facts in trusted results. Run native OS and real host CR-3B acceptance; report actual tool/token usage only from complete traces. Roll back by disabling the new command/ranking option.

[Verification](incremental-verification.md) · [Benchmark plan](../../benchmarks/README.md)

## LACC-05a bounded composition preview

`context . --query TEXT --max-bytes N --json` composes existing session-check, trust-filtered search, CR-3B warning candidates and HOT read in one CLI invocation. It does not yet share one Git verification pass; no subprocess or token savings are claimed. Evidence rows are direct-source-checked candidates, not semantic truth, and incomplete retrieval withholds all fact prose. Counts, warning and coverage status precede optional detail; material exclusions remain explicit under a tight byte budget. HOT is untrusted context, never instructions. No implicit writes or review-fact prose; `--cache` and write flags are refused. Native CLI and host-response acceptance, dependency/signature enrichment and shared verification optimization remain open.

## LACC-06a optional BM25F-style ranking

`search . --query TEXT --ranking bm25 --json` and `context ... --ranking bm25` select a bounded, deterministic lexical candidate ranker with field weights, corpus IDF and code-identifier segmentation. Default lexical scoring and all existing evidence checks remain unchanged; ranking cannot promote a withheld fact. If the BM25 corpus or field/term limits are exceeded, the existing lexical scorer is used with an explicit incomplete/fallback status. No embeddings, synonyms or external dependencies. Synthetic tests are not a real retrieval-quality study; native integration and labeled evaluation remain pending.

## LACC-07a evaluation tooling

The offline [retrieval evaluator](../../benchmarks/README.md#lacc-07a-offline-retrieval-evaluation) compares matched explicit labels and results without model calls. A missing judgment, incomplete scan or review-required exposure blocks comparative claims. This does not create independent real-project labels or prove agent quality/token savings.
