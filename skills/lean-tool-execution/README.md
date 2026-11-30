# Lean Tool Execution

Independent experimental second skill of LACC. The offline candidate provides capability routing, catalog discovery, deterministic synthetic workflows, local receipt reuse and explicit memory selection. The CLI does not dispatch live MCP calls.

Requires Node.js 22+; no dependencies, Python, Bash, Git or memory skill needed by these commands. Node 22.20+ is required by the separate pinned skills installer.

From the repository root on a clean develop checkout:

```sh
node skills/lean-tool-execution/scripts/lte.mjs demo
node skills/lean-tool-execution/scripts/lte.mjs capabilities --json
node skills/lean-tool-execution/scripts/lte.mjs route --tool-count 20 --result-bytes 100000
node --test tests/test_lte_foundation.mjs
```

For an installed copy, invoke its absolute scripts/lte.mjs path using literal arguments. A local host manifest can be supplied explicitly from the current project. See templates/host.example.json. Host access is never inferred from environment variables.

Candidate installation (develop only; not a public main release):

```sh
npx skills add https://github.com/vzubcu/LACC/tree/develop --skill lean-tool-execution
```

Pinned external installer and real host acceptance pending. Copy the whole skill directory for isolated local tests if needed. No automatic installation, global configuration changes or live connector calls.

[Execution contract](references/execution-contract.md) · [Security](references/security.md) · [Host compatibility](references/host-compatibility.md)

## Local catalog discovery

From the repository root (or use a project-local catalog and the installed absolute CLI path):

```sh
node skills/lean-tool-execution/scripts/lte.mjs catalog import --file skills/lean-tool-execution/templates/catalog.example.json
node skills/lean-tool-execution/scripts/lte.mjs tools search --catalog skills/lean-tool-execution/templates/catalog.example.json --query issues
```

Use the returned catalogRevision in tools describe --catalog FILE --id demo:list_issues --expect-revision SHA256. Import only validates; no file is created or updated. Search returns names and schema digests by default; descriptions are opt-in. See [catalog contract](references/catalog.md). No live tool calling, permissions, full JSON Schema validation or privacy guarantee.

LTE-02 isolated validation: `node --test tests/test_lte_foundation.mjs tests/test_lte_catalog.mjs` passed 17/17 on Linux container Node 22.16.0. Full repository, external installer and native/host acceptance remain pending. The entire bounded snapshot is parsed locally; only selected metadata is disclosed to the model. This is not live lazy schema retrieval from MCP servers.

## Deterministic offline workflows

See [fixture engine contract](references/fixture-engine.md) and `tests/test_lte_engine.mjs`. Preview validates a plan against an explicit catalog and policy; run requires the exact preview digest and synthetic fixture. Eight fixed operators; no generated code. Partial/blocked runs exit 3. 27/27 isolated LTE tests passed (Linux Node 22.16.0); integrated/native gates remain open.

## Optional connected-client embedding

[LTE-06 adapter candidate](references/connected-client.md) accepts an explicitly authorized, already-connected client in trusted embedding code. CLI remains offline; real SDK and transport acceptance pending. No live write dispatch. 34/34 isolated LTE tests passed, including seven mock-client cases.

## Reuse, optional memory and measurement

[Workflow receipts, memory export and benchmark contracts](references/reuse-and-metrics.md). Offline fixture reuse and read-only metadata compatibility; no authenticated approval or live permission. 42/42 isolated LTE tests passed. Run the offline benchmark from a checkout with `node benchmarks/lte/fixture-benchmark.mjs`. Actual tokens/cost unmeasured.

## Consolidated offline candidate

[Consolidated contracts](references/consolidated-contracts.md). 51/51 isolated LTE tests passed on Linux Node 22.16.0, including standalone copied skill demo, explicit receipt storage, snapshot revalidation and write safety simulation. No external writes or arbitrary code. The native matrix and real SDK/host acceptance remain pending. See [LTE acceptance](../../docs/architecture/lte-acceptance.md).

## SDK bridge (LTE-06b)

[Explicit SDK v1/v2 bridge](references/sdk-bridge.md): trusted host authorization per request, shared pagination/call/byte/time limits, cancellation and fail-closed result handling. Nine mock bridge tests passed. Actual SDK in-memory smoke harness authored, not run; SDK must be reviewed and provisioned independently. Standalone CLI remains offline.

[Enterprise foundation candidates](references/enterprise-foundation.md): persistent synthetic journal, extended schema bounds, fixture-cache library, advisory routing and regression decision. Seven isolated library tests passed; integration and native acceptance pending.

Extended fixture workflows now support scalar argument bindings, lazy conditional selection, sequential bounded batches and optional strict string-value disclosure. Four isolated graph/policy tests passed; integrated regression authored. No live parallelism or dynamic MCP dispatch.
