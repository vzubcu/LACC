# Benchmark plan and status

**Status: planned; no complete real-model A/B dataset or savings percentage published.**

Unit tests use synthetic counters to verify arithmetic and adapters. Installer checks verify
packaging. The handoff exercise validates one workflow. None is a token-economy benchmark.

## Memory v3.1 triage correctness (offline)

Run the regression tests locally, with no model calls or GitHub Actions:

```bash
python3 -m unittest discover -s tests -p 'test_memory_doctor.py' -v
python3 -m unittest discover -s tests -p 'test_memory_search.py' -v
```

The tests cover stale source detection, invalid keys, review-state facts,
key-based potential-conflict reporting, exclusion of conflict groups from
default search, retained keys after selected revalidation, read-only
behavior and bounded output. An explicitly keyed conflict is only a
**candidate for semantic review**, not proof that either fact is false.

The regression fixture is synthetic: it does not measure production conflict
precision/recall, false-positive rates, agent quality or model-token savings.
These require independently reviewed project evidence and matched real agent
sessions. Neither the doctor nor the retrieval tool records token usage.

## Memory v3.0 retrieval quality (offline)

The local test `tests/test_memory_search.py` contains a deliberately
synthetic **3-query Recall@5 acceptance fixture**, covering source-backed
architecture, decisions and lessons. It also checks deterministic rank,
UTF-8 output budgets, stale-source fail-closed behavior and review labels.

Run without model/API usage or GitHub Actions:

```bash
python3 -m unittest discover -s tests -p 'test_memory_search.py' -v
```

This fixture is a regression test, **not empirical project-wide recall or
token savings**. A meaningful later recall study requires independently
labeled questions from real projects, fixed memory snapshots and ranking
metrics such as Recall@5, stale-fact exposure and output bytes. Measure total
agent tokens separately using complete paired model sessions. No percentage
for either quality or token savings is published from these synthetic cases.

## LACC-01 measurement update (planned)

Before LACC-02 collect an offline baseline for 10/100/1000 facts (shared and unique sources): Git subprocesses, wall time, checked/withheld counts, output bytes and peak memory where available. Repeat identical fixtures after LACC-02/03, record OS/runtime/SHA and report failures. Bytes and latency are not tokens.

For the new real-host pilot, pin the current integrated LACC candidate and native memory setting, compare no skill / native memory / LACC / LACC with context engine when available. Use paired tasks, cold and warm cohorts, independent quality checks and complete usage traces including maintenance, retries and delegated agents. Keep the historical v2.4 experiment below as historical methodology, not the current candidate. Pre-register task prompts, retrieval labels and acceptance thresholds before testing; publish aggregate sanitized data and negative outcomes, not private raw traces. Measure Recall@k, Precision@k, MRR and stale exposure separately from full-run token/cost results. A missing trace is unmeasured, not zero.

### Offline verification baseline runner (authored, not executed)

Run `node benchmarks/verification-baseline.mjs` or pass `--cli /absolute/path/to/lacc.mjs` to compare a separate pinned checkout without changing it. Record that checkout SHA. The runner creates disposable synthetic Git repositories (10/100/1000 facts, shared/unique sources), repeats the default check three times, counts Git Trace2 start events and reports elapsed time, output bytes, checked counts and status. It requires working local Node/Git; OS cache state and peak memory are not controlled or measured. No model calls. The default 64-fact scope is intentionally kept identical for the comparison; use separate full-scope experiments later. Results remain unmeasured until executed. LACC-03a adds `--mode legacy|guarded|batch`; compare guarded versus batch on the same pinned CLI and verify reviewed counts/status before comparing Git starts or timing. No savings claim is inferred from the runner.

## Initial pilot (historical protocol)

Run three fixed tasks with five matched repetitions per task, in separate fresh sessions:

| Task | Acceptance evidence |
|---|---|
| Small source rename | Correct imports/references and the same application tests pass |
| Event payload/unit change | Producer/consumer checks pass and no consumer is silently omitted |
| Memory handoff/maintenance | Invariants, evidence and pending checks survive; no false stamp |

Compare no skill vs v2.4 first: 3 tasks × 5 pairs × 2 arms = 30 complete runs for one
agent/model/configuration and one cold/warm regime. This is a proposed pilot size, not work
already executed. Add native-memory vs v2.4 and v2.3 vs v2.4 comparisons separately. Measure
cold initialization and warmed-memory regimes independently, including maintenance overhead.

Alternate/randomize arm order. Keep application fixtures, task prompts, exact model version,
reasoning settings, tools, permissions and acceptance checks matched. Reset mutable memory
between repetitions. Equivalent warm knowledge must be documented in each arm's native format.
Record which native auto-memory features are enabled; avoid accidental double-memory treatment.

## Optional Rider pilot (total tokens only)

For Claude Agent inside Rider using JetBrains AI, Session explorer can expose
per-session total tokens when that analytics view is available. Use the
standalone `scripts/session-totals.py` comparator; do not convert context-window
percentages or AI Credits into token estimates. Use separate matched sessions,
the same model/configuration/fixture, a settled total and independently
verified quality. The schema, example and constraints are documented in the
[benchmark protocol](../skills/lean-context-memory/references/benchmark.md#jetbrains-rider-agent-session-totals).
If totals cannot be obtained, the experiment is unmeasured.

Codex `exec --json` uses `usage-report.py capture-codex-exec`, not
`capture-codex` (which handles internal rollout logs).

## Dataset and report contract

Use the optional usage tooling bundled with [lean-context-memory](../skills/lean-context-memory/README.md)
and its [measurement protocol](../skills/lean-context-memory/references/benchmark.md).
Each dataset needs a sanitized experiment manifest with application fixture revision,
installed skill revisions, exact agent/model/configuration, variant definition, prompts or
safe prompt identifiers, initialization/warm-state preparation, execution order, trace-coverage
notes and independent acceptance results. Provider aliases alone are not exact model identities.

Keep all repetitions, including failures and increased usage. Compare whole-run reported
input/output/cache counts; include every retry and child agent or disable delegation in both arms.
Report each task and the aggregate, paired median/range, sample size and quality pass counts.
Peak observed main-session input is a context proxy, not exact free context capacity.
Report costs separately because cache reuse, output mix and rates may change the conclusion.

Five pairs are an initial observation, not a general guarantee or a significance threshold.
Future published claims must identify the dataset, agent/model, tasks, cache regime and limitations.
Raw traces may contain private source, prompts or secrets; they are not automatically public artifacts.

### Node session-total comparison candidate (UR-4 M4)

`node <skill_dir>/scripts/lacc.mjs session-totals baseline.jsonl optimized.jsonl --json` reads two explicit bounded JSONL files with the existing session-totals fields. No discovered sessions or estimated counts; quality must pass for any savings claim. Keep the Python comparator until differential and native acceptance. This tool is not real-agent benchmark data.

### Node usage-report candidate

Use `node <skill_dir>/scripts/lacc.mjs usage-report compare baseline.jsonl optimized.jsonl --json`. For capture, use `usage-report capture-api|capture-codex|capture-codex-exec TRACE --task-id ID --pair-id ID --model MODEL --fixture-commit SHA --config-id ID --cache-mode cold|warm --quality passed|failed|unverified` (capture-api also requires `--format openai-responses|openai-chat|anthropic|gemini`). Explicit per-million rates are supported only together; cache-write pricing is refused. Legacy contract and real-agent benchmark acceptance remain unchanged. Node bounds and mixed-cohort rejection are intentional candidate differences.

## LACC-07a offline retrieval evaluation

`node benchmarks/retrieval-eval.mjs LABELS.jsonl BASELINE.jsonl OPTIMIZED.jsonl --k 5` compares explicit outputs against independently supplied labels on identical query/fixture/snapshot identities. Labels rows: `query_id`, `fixture_commit` (Git object ID), `snapshot_sha` (hash of frozen memory snapshot), `judgments: [{fact_id,label}]`, where label is relevant, irrelevant or review-required. Prediction rows: same identity, `status: complete|incomplete`, `results: [fact_id,...]` in ranked order (max 20). Use stable opaque fact IDs and label every returned item; do not drop incomplete or failed attempts. No raw source text is required. Reports Recall@k, Precision@k (k slots), MRR@k, review-required exposure and unknown labels. Comparative deltas are blocked on incomplete queries, unknown labels or any review-required exposure. Synthetic tests exercise arithmetic/validation only. Independently labeled real-project datasets, matched real-agent quality, total tokens and performance remain required.
