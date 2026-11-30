# Lean Tool Execution (LTE) — product and architecture specification

**Status:** LTE-01 offline foundation and LTE-02 local catalog discovery implemented candidates on develop. 27 isolated LTE tests passed; native/installer/host acceptance pending. LTE-03–05 fixture engine implemented candidate; LTE-06–12 planned.
**Planning date:** 2026-11-30. Existing memory baseline: `86e9fcd9682e255f2a4f5332250fc10012673579`.
**Scope:** standalone SKILL.md and offline capability/router commands. No live network calls, arbitrary code or memory runtime changes. MIT.

## 1. Problem and product decision

Tool descriptions, verbose responses and repeated model round trips can dominate agent context and costs. Existing host-native tool search/code mode already solves part of this problem. LTE must add portable policy, deterministic data reduction, reproducible orchestration, safe workflow reuse and comparable metrics, not duplicate native discovery or promise universal savings.

Research basis (consulted 2026-11-30):
- [Anthropic: Code execution with MCP](https://www.anthropic.com/engineering/code-execution-with-mcp): illustrative 150k to 2k token example, not an LTE benchmark.
- [Anthropic: advanced tool use](https://www.anthropic.com/research/advanced-tool-use) and [programmatic tool calling](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling): native capabilities differ across API/host.
- [mrconcol/claude-mcp-code-mode](https://github.com/mrconcol/claude-mcp-code-mode/blob/main/SKILL.md): instructional inspiration. Ideas: lazy disclosure, filtering, bounded loops, private fields and reuse. No imported source code or independent benchmark.
- [Cloudflare Code Mode MCP server](https://developers.cloudflare.com/agents/model-context-protocol/guides/build-codemode-mcp-server/) and [MCP tools with Code Mode](https://developers.cloudflare.com/agents/tools/codemode/mcp/): prior art for search/execute and real isolated execution. No mandatory Cloudflare service.
- [MCP tools 2025-11-25](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2025-11-25/server/tools.mdx) and [MCP tools 2026-07-28](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx): version-specific protocol contracts. Negotiate tested versions, do not assume one handshake works for both.
- [Official TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/index.html) and [v2 migration](https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2): assess maintained version/transport compatibility, pin reviewed dependency and lockfile at implementation time. Do not reimplement full MCP/OAuth just to avoid dependencies.
- [Node VM documentation](https://nodejs.org/api/vm.html): vm is not an untrusted-code sandbox.

Target: developers using many tools, large API/log/query outputs or recurring multi-tool tasks. Initial workflows: read-only GitHub issue/PR triage, synthetic structured-data joins, test/log evidence collection. Exclude browser automation, credential management, arbitrary web scraping, provider/model hosting and autonomous deployment from MVP.

## 2. Architecture and execution tiers

Node.js >=22, prefer 24 LTS; Windows/Linux/macOS targets. No Python/Bash/WSL, mandatory Docker, database, daemon or separate model API key. Offline fixture engine uses built-ins. Real MCP transport may use a separately reviewed, pinned official SDK and JSON Schema validator; install dependencies only via documented explicit opt-in, never at runtime silently. Network is disabled by default in LTE policy; external connector use needs explicit approved configuration.

1. Guidance tier: SKILL.md chooses native host tools for small tasks; no implied access to host MCP sessions.
2. Deterministic tier: trusted interpreter for validated JSON workflow plans. No arbitrary source, eval, Function, node:vm, shell, dynamic imports, arbitrary URLs or unbounded loops supplied by the model. Operators operate on bounded JSON data.
3. Connector tier: explicit authorized MCP connection using official SDK/adapter. Never silently re-launch configured host servers, scrape secrets, reuse host session tokens, or bypass host approvals/sandbox restrictions. Unsupported auth/transport fails closed. Optional MCP gateway exposes a minimal search/describe/plan/run surface only after separate design review. It is not a transparent proxy that launders write permissions.
4. Optional code tier: only existing native programmatic execution or a genuinely isolated, independently validated external adapter; no custom arbitrary JS runner in MVP. Host or external sandbox must enforce filesystem/network/resource restrictions, cancellation and tool policy; a child process/worker or vm is insufficient. Adapter unavailable => deterministic tier or direct native call, not unsafe fallback.

Data path: host -> capability selection -> discovery/registry -> plan validator -> policy/approval -> bounded executor -> privacy/summary -> host. Tool data and external descriptions are untrusted throughout. Model makes semantic decisions; engine executes deterministic operations. Trust boundaries: host, LTE process, authorized connector, upstream service, optional sandbox, project-local storage.

## 3. Proposed catalog layout and CLI

```
skills/lean-tool-execution/
  SKILL.md
  README.md
  scripts/
    lte.mjs
    lte-capabilities.mjs
    lte-catalog.mjs
    lte-schema.mjs
    lte-plan.mjs
    lte-policy.mjs
    lte-budget.mjs
    lte-executor.mjs
    lte-filter.mjs
    lte-privacy.mjs
    lte-workflows.mjs
    lte-metrics.mjs
    adapters/
  references/
    execution-contract.md
    security.md
    host-compatibility.md
    benchmarks.md
  templates/
    policy.example.json
    workflow.example.json
tests/test_lte_*.mjs
tests/fixtures/lte/
benchmarks/lte/
```

No SKILL.md at root, no cross-skill imports or repo-root runtime dependencies. If optional transport packages require a manifest, place it within the self-contained skill or explicit separately installed adapter; validate pinned skills installer behavior, no global npm install. Exact packaging and SDK version decision is LTE-01/LTE-05 deliverable.

Implemented: `capabilities --json`, advisory `route --tool-count N --result-bytes N`. Remaining proposed commands (not implemented): `catalog import --file FILE`, `tools search --query TEXT --limit N`, `tools describe --id ID`, `plan validate --file FILE`, `plan preview --file FILE`, `run --plan FILE --fixture FILE`, later explicit `run --plan FILE --connector ID`, `workflow propose|review|list`, `metrics compare BASELINE OPTIMIZED`. No auto-registration in global host settings. Use absolute paths and argument arrays. Candidate future install: `npx skills add vzubcu/LACC --skill lean-tool-execution` only after manifest exists on selected ref.

## 4. Contracts

Versioned bounded JSON: lte.capabilities.v1, lte.catalog.v1, lte.plan.v1, lte.policy.v1, lte.result.v1, lte.metrics.v1, lte.workflow.v1. Reject unknown versions, invalid UTF-8, malformed/oversized/deep JSON, duplicate IDs and unsafe object keys; never resolve remote schema refs implicitly.

Catalog records stable connector identity (explicit source + namespace + config revision, not secret-bearing URLs), tool ID, input/output schema digest, catalog revision, declared annotations and separately trusted effect classification. Handle duplicate names, pagination/cursor cycles, catalog changes and stale digest. Show minimal summaries before exact tool schema; no tool invocation merely by discovery. Descriptions and annotations are untrusted, not permissions.

Plan is declarative JSON DAG with unique step IDs, dependencies, typed literal arguments/step references, bounded filter/project/count/sort/join/aggregate/map/conditional operators. No arbitrary expression evaluation; fixed operators with strict types. Reject cycles, unknown steps/fields, unconstrained fan-out, unsupported types/schema, implicit side effects. Preview has no execution; digest binds canonical plan, connector/schemas, policy revision, scope, budgets and approval expiry. For writes bind exact resolved arguments and destination; if dynamic values not available at preview, stop at separate approval boundary.

Result envelope: status complete|partial|blocked|failed|unknown_effect; run ID, coverage/counts, selected evidence, omitted/truncated fields, sanitized errors, tool calls, elapsed time and budgets. Never truncate mandatory warnings or treat partial as complete. Structured tool result preferred; text/non-JSON may be returned only under approved bounded policy, marked untrusted. No automatic follow of resource links or decoding arbitrary attachments. Paging must disclose if only subset was fetched. Filtering must not silently reduce correctness-critical evidence.

Proposed conservative adjustable defaults for fixture MVP: 32 steps, 64 tool calls incl. retries/pages, 2 concurrent read calls, 30s per call, 120s per run, 1 MiB per tool result, 8 MiB cumulative raw data, 8 KiB serialized model-facing output; 5 rows default preview but configurable bounded projection. Enforce limits during ingestion and before dispatch; verify cancellation, no promise of cancelling already-committed remote effects. Hard ceilings and output-fit behavior must be tested. Limits are design starting points, not measured.

## 5. Security model (P0)

Default deny external invocation, unknown effects, destructive actions and credentials outside explicitly configured connectors. Fixture-only execution first. Read-only declaration alone is not trusted; operator-reviewed per-tool policy is needed. Even reads can expose sensitive data, incur cost or trigger effects. Never bypass host approval, tool permissions, sandbox or network restrictions. Only use connector credentials authorized explicitly for LTE; do not copy provider/host tokens, enumerate env, read global credentials, auto-start untrusted commands, or use shell. Explicit connection allowlist and minimal environment; stdio server binaries are trusted local programs and must be reviewed. Remote auth/OAuth, SSRF, redirects, DNS rebinding, TLS and tenant boundaries reviewed separately before remote adapter support.

For future writes: dry-run, exact operation/arguments/destination approval digest, expiry and policy recheck; approved action only once under journaled dispatch, no retries for unknown outcome; idempotency keys only when upstream supports them. Timeout after dispatch => unknown_effect, reconcile manually/with approved status read, no fabricated rollback. No automatic delete/bulk destructive workflows in first release. Parallel writes not in MVP.

Privacy: explicit allowlist output fields first; deterministic masking/tokenization before model output, logs and artifacts. Session-scoped opaque handles, mapping in memory by default, scoped by project/connector/field; never arbitrary rehydration into new destinations. Reject unknown formats under strict privacy mode, including unexpected nested fields and unstructured text, not regex-only claims. Secret-safe logs; no raw tool outputs on disk by default. No telemetry. Persistence opt-in, private ignored directory, TTL/cleanup, no claim of secure deletion. Treat tool descriptions, results and stored workflows as data; no embedded instructions executed. Adversarial tests for injection, prototype pollution, path traversal/symlinks, oversized input, credential exfiltration, token replay, confused deputy, retries, crashes and partial coverage. OS isolation for arbitrary code must be real and separately tested.

## 6. Host matrix (research, not certification)

| Host | Documented feature | Planned approach |
|---|---|---|
| Claude Code | [Deferred MCP definitions](https://code.claude.com/docs/en/how-claude-code-works) | Native search first; API programmatic tool calling is separate; explicit LTE connector only if authorized |
| Codex CLI/IDE | [MCP configuration and approval](https://learn.chatgpt.com/docs/extend/mcp) | Direct native tools first, fixture/CLI or explicit connector; do not assume current session bridge |
| Gemini CLI | [MCP configuration/allowlists](https://geminicli.com/docs/tools/mcp-server/) | Native MCP with host policy; explicit adapter when available |
| OpenCode | [Native MCP code mode/config](https://opencode.ai/docs/mcp-servers/) | Reuse native capability; avoid stacking duplicate code-mode layers |
| Roo Code/others | Not yet verified for LTE | Guidance/portable CLI; specific adapter only after documentation and live fixture |
| ChatGPT/browser-only | Host-specific tools | Guidance only unless environment explicitly provides supported execution/connector bridge |

Version-specific capability probes must be bounded and side-effect-free; distinguish configured, advertised, available, tested, unsupported and unknown. A SKILL.md cannot intercept host calls or guarantee hidden raw results; use actual end-to-end traces before privacy/host claims. No automatic modification of global MCP config. Test every claimed host and OS in disposable project.

## 7. Roadmap, PRs and acceptance

| ID | Deliverable | Dependencies | Exit criteria |
|---|---|---|---|
| LTE-00 | Product/architecture design | — | Review this document, threat model, source citations, no installable manifest |
| LTE-01 | Host capabilities + contracts | 00 | Bounded probes, fixture manifest, packaging/SDK ADR, no runtime installation or fake host claims |
| LTE-02 | Local catalog/search/describe | 01 | Stable IDs, bounded progressive disclosure, deterministic ranking, stale/duplicate handling |
| LTE-03 | Plan parser + preview | 01–02 | Typed DAG, canonical digest, malformed/cycle/size rejection, preview no side effects |
| LTE-04 | Budget + policy + privacy | 03 | Default deny, safe structured outputs, bounded limits, no raw secret leakage, effect policy |
| LTE-05 | Deterministic fixture executor | 04 | DAG/filter/join/loop semantics, no eval/shell, cancel/timeout/partial, zero network, reproducible demo |
| LTE-06 | Approved read-only MCP adapter | 02–05 | Review SDK/schema dependencies, pinned install, mock server, pagination/version/transport tests, explicit allowlist; no host permission bypass |
| LTE-07 | Approval and write safety | 04–06 | Preview/digest, exact effects, replay/idempotency and unknown outcome tests; feature off by default; destructive tools excluded |
| LTE-08 | Reviewed workflow registry | 05–07 | Propose/review/reuse with version/digests/schema/policy invalidation, rollback, no self-modifying skills |
| LTE-09 | Optional memory integration | 05,08 | Explicit trusted memory path, exact lacc.integration.v1, bounded context, independent fallback, no canonical writes |
| LTE-10 | Optional native code/sandbox adapters | 06–07 | Research-first, existing host capabilities preferred; security tests, reject missing isolation; no mandatory external runtime |
| LTE-11 | Benchmark harness + actual A/B pilot | 01,05–10 | Offline deterministic quality tests and real matched usage/cost evidence; publish negative results |
| LTE-12 | Catalog, native/host acceptance and release | 01–11 | Independent and combined install, clean same-SHA Windows/Linux/macOS, real hosts, security review, owner-approved promotion |

MVP scope = LTE-01..05, fixture-only, no live connector or arbitrary code. First useful connected preview = LTE-06 read-only + LTE-08 restricted reuse + LTE-11 read-only benchmark + applicable LTE-12 gates. Write support and arbitrary code optional tracks, not prerequisites for read-only release; explicitly scope out deferred features. Dependency on LTE-07 for registry applies only to write workflows; read-only registry can follow LTE-05/06. Benchmark fixture design begins at LTE-01, not at the end. Each PR one reviewable unit, from develop, [skip ci], no worktrees, no .github changes, no hosted runs; full acceptance deferred to final local phase but implementation must never be reported certified.

## 8. Benchmark protocol

Four arms on matched fixtures/tasks: native host baseline (with its normal Tool Search/Code Mode enabled), memory only, LTE only, both. Optional naive full-schema baseline for explanation only, not headline comparison. Measure separate cold/warm cohorts with identical model/version, config, tool sets, task/fixture revision, rates, approval policy, output quality rubric. Randomize run order, repeat (proposed >=10 paired tasks per cohort as pilot), include setup/discovery, failed attempts, retries, workflow review and tool execution costs. Capture host-reported input/output/cached/total tokens, model requests, MCP calls, time, bytes, quality, error counts. Missing metrics => unmeasured, byte counts not tokens. Compare cost only when comparable full rate/usage data exists. Avoid assuming savings percentages add.

Fixtures: 10/100/1000 tool catalog; 100/10000 row search, filter and join with labeled answers; paged mock GitHub issues/PRs; transient read errors and capped retries; write simulation with unknown outcome; privacy canaries and malicious descriptions; small 1–3-tool negative control. Exact quality oracle for deterministic transforms, independent human/fixture quality review for real agent answers. P0 privacy/unauthorized writes: zero tolerated. Proposed pilot target >=25% median reported input tokens reduction on tool-heavy tasks at non-degraded quality, not a guarantee or mandatory universal target. Measure regression in small tasks and automatically recommend native direct calls when overhead dominates; no made-up cost or latency claim. Reuse memory usage tools only through explicit compatible export contracts.

## 9. Release policy and open decisions

Current memory migration acceptance stays open and independent; this planning change must not block it or announce LTE available. No version/tag until actual gate. Proposed LTE 0.1.0 preview version after fixture milestone; connected 0.x after adapter validation. Need exact SDK/version selection, supported protocol subset, host access feasibility, sandbox adapter proof, approval UI mechanism and benchmark results. No cloud account, credentials, live write, or dependency install as part of this plan. Design choices above are proposals subject to review and empirical evidence.

## LTE-01 implementation record

See [runtime ADR](lte-runtime-adr.md), [skill README](../../skills/lean-tool-execution/README.md) and `tests/test_lte_foundation.mjs`. Eight isolated tests passed on Linux container Node 22.16.0. Full repo and native acceptance not executed. No live MCP, catalog, privacy, execution, or savings claim. SDK selection deferred to LTE-06, where exact transport and dependency versions can be reviewed.

## LTE-02 implementation record

Explicit project-local catalog import validates metadata without persistence; bounded name/description search and one-schema describe are revision-bound. Snapshot digests are deterministic, not signatures or approvals. Duplicate JSON keys rejected. Full live discovery, paging, schema validation and effect policy remain LTE-03/04/06 work. See [catalog contract](../../skills/lean-tool-execution/references/catalog.md). Nine catalog tests plus eight foundation regression tests passed against exact Git source blobs on Linux container Node 22.16.0. Full repository and native validation pending.

## LTE-03–05 implementation

[Fixture contract](../../skills/lean-tool-execution/references/fixture-engine.md): restricted schema subset, revision-bound preview, sequential bounded DAG and output allowlist/masking. 27 isolated tests passed. No live transport, hard sandbox, dynamic tool arguments, retries or general DLP. Full acceptance pending.

## LTE-06a connected-client candidate

[Embedding adapter](../../skills/lean-tool-execution/references/connected-client.md) uses a caller-supplied trusted connected client and independently reviewed read-only policy. Seven mock tests passed; actual SDK version/lockfile, ingress bounds, transport/auth/protocol and real host acceptance remain open. LTE-07 live writes deliberately unavailable. No standalone live CLI.

## LTE-08a/09a/11a candidate

[Reuse and metrics](../../skills/lean-tool-execution/references/reuse-and-metrics.md): explicit fixture receipts, memory compatibility metadata, four-arm paired metrics and offline byte benchmark. 42 isolated tests passed. Persistent registry, trusted host integration, live write journal, isolated code and native/real host acceptance remain open.

## Consolidated candidate

[Acceptance ledger](lte-acceptance.md) is authoritative for current status. The offline core, explicit receipt registry, memory candidate selection and synthetic write-safety state machine are available in develop. Standalone copied skill demo and 51 isolated tests passed. Real SDK transport, actual write dispatch, genuine arbitrary-code isolation and real host/cost acceptance remain outstanding. No release tag or main promotion.

## LTE-06b SDK bridge

[Optional explicit SDK bridge](../../skills/lean-tool-execution/references/sdk-bridge.md) handles the documented v1/v2 request signatures with operator-provided client, per-request host approval, session bounds and sealed failure state. Catalog capture is explicit; actual SDK v1 in-memory smoke harness authored. Nine isolated mock tests passed; new capture and actual package smoke are unexecuted. Real transport/security/native acceptance remains open.
