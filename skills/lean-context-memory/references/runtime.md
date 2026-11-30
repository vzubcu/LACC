# LACC v3.2 — Universal runtime selection

LACC is a skill plus optional local helper tools. Installing its SKILL.md does not install or guarantee a runtime. **Never claim a check ran unless its tool actually ran.**

## Use available capabilities, not assumptions

| Environment | Mode | Allowed guarantees |
|---|---|---|
| Node.js 22+ + Git | Node CLI (preferred on Windows) | Initialize, read, search, source-backed health/doctor, sync and reviewed checkpoint stamping |
| Python 3.9+ + Bash + Git | Legacy Python/Bash | Existing fully featured helpers, including selective revalidation and compact preview/apply |
| Python 3.9+ + Git but no Bash | Python CLI subset | read, search, health, doctor, context and benchmark tools; shell scripts unavailable |
| Agent file tools + Git, no Node/Python/Bash | Native agent fallback | Read files, check history and edit instructions manually, mark results unverified until independent checks |
| No executable Git | Degraded/Unverified | Read memory and search only as *unverified* lower-trust notes; no verified provenance claims or stamping |

To discover actual tool support when Node exists:

```
node <skill_dir>/scripts/lacc.mjs capabilities
```

## Node.js CLI — zero npm package dependencies

Use Node.js directly, not `npx lacc` (there is **no published package** called LACC configured by this repository):

```
node <skill_dir>/scripts/lacc.mjs init . --agent claude
node <skill_dir>/scripts/lacc.mjs session-check . --json
node <skill_dir>/scripts/lacc.mjs sync .
node <skill_dir>/scripts/lacc.mjs read .
node <skill_dir>/scripts/lacc.mjs search . --query "tenant isolation" --json
node <skill_dir>/scripts/lacc.mjs health . --json
node <skill_dir>/scripts/lacc.mjs doctor . --json
```

There is no WSL, Bash, Python, provider API, Docker, daemon or network access requirement for these commands; **Git is required to establish trusted evidence**. The Node implementation uses only Node.js builtins and local files, and does not install extra dependencies. Node is required **at invocation time**, not just at installation time.

Read-only commands: capabilities, read, search, health, doctor and sync (without `--stamp`). `init` writes agent bridges and missing templates but does not replace existing facts. `sync --stamp` is a write operation guarded by Git and health checks; agents must review semantics and tests before invoking it. No auto-promotion of stale or conflicting facts. `--json` enables structured output on search, health and doctor. `read --topic name.md` and `--max-bytes` remain bounded.

**Experimental BF-2a/BF-2b:** the Node CLI now supports `ctx-slice`,
`reference-scan` (bounded lexical candidates, not a resolved call graph),
and `signatures` (multi-language heuristics). Exact Python declaration
starts can be delegated directly to the existing Python 3.9+ stdlib AST
script **without Bash**; `--require-ast` fails closed when it is
unavailable. The Node CLI also has transaction preview/apply/recovery
functions for the separately documented canonical memory workflow.
The older Python `memory-maintain.py compact/revalidate` operations and
detailed benchmark import adapters are **not** claimed as migrated.
Keep legacy helpers available where their semantic contract differs;
no native Windows/Linux/macOS release validation has been completed
for the stacked feature branches. See
[BF migration contract](../../../docs/BASH_FREE_RUNTIME_MIGRATION.md).

## If there is no Node.js either

Use the host's available file read/search/edit and Git tools when available. Manually load `memory/ACTIVE_STATE.md` and `memory/MEMORY_INDEX.md`, inspect only relevant topic facts and their source files, and keep the agent's active task state up to date. Without Git verification, treat every recalled fact as **unverified**. Never invent a checked commit, suppress pending review or silently mark memory healthy. Explain the unavailable automated capabilities and ask for approval before installing dependencies. The Markdown skill remains useful, but does not magically execute portable code.

## Local-only validation

```
node --test tests/test_node_runtime.mjs
```

Node tests create isolated temporary Git repositories and do not require Bash or Python. Windows and Linux parity should be validated on a real Windows workstation and at least one Linux runtime. No GitHub Actions workflows or runners are added. See also the existing Python suite for regression parity. Results from helper tests cannot establish token savings.

## Develop preview: RD-4 optional JS/TS alias and private parser cache

Native Node.js 22+ + Git is the intended environment on **Windows,
Linux and macOS** (Apple Silicon/Intel); no WSL, Docker, Bash,
Python, .NET, PHP or LSP is required.

```bash
node <skill_dir>/scripts/lacc.mjs dependency-impact . --semantic --json
node <skill_dir>/scripts/lacc.mjs dependency-impact . --cache --json
```

`--semantic` uses exact literal tsconfig/jsconfig JS/TS aliases
only. `--cache` **writes private parser-token metadata**, not memory
or trusted Git evidence. On-disk hints are always re-parsed before
they can influence a dependency edge; current Git verification is
never cached. No host-specific binaries, measured speedup or semantic
proof are claimed. Tests **must be executed on real macOS**, Windows
and Linux before release; do not infer macOS support from Linux alone.
See [semantic/cache reference](semantic-cache.md).

## Develop preview: CR-4 task-scoped disclosure summaries

The optional `disclosure-summary . --task <id> --json` command
groups findings from the bounded session gate with brief or `--detail`
modes, without changing canonical memory. `--deps` opts into
experimental static dependency analysis. It reports all unresolved
warnings and explicitly distinguishes new from previously
agent-seen markers; no suppressed/confirmed facts are invented.

An agent may run `disclosure-mark-seen` only for an **actually observed
current finding**, with `--task`, `--id` and matching
`--expect-head`. This explicit action writes private advisory
metadata with at most seven-day validity. The CLI never proves a
user was notified, never resolves memory, and performs no periodic
file cleanup. See [CR-4 disclosure UX](disclosure-ux.md).
Behavioral tests are authored but not executed.

## Develop preview: CR-3 agent/host disclosure contract

The local CLI can describe the **instruction-only** host protocol:

```powershell
node <skill_dir>/scripts/lacc.mjs disclosure-contract
node <skill_dir>/scripts/lacc.mjs init . --agent all
node <skill_dir>/scripts/lacc.mjs doctor . --json --explain
```

`disclosure-contract` reports Codex/Claude/Gemini/Roo instruction
bridges, never observed user delivery. `init` updates marked LACC
instructions in AGENTS.md and referenced native files; previously
installed projects must rerun it to receive CR-3 guidance. Agents
should tell users about **material, task-relevant** memory uncertainty
before relying on the affected fact, without claiming notification
unless host evidence exists. This is not a messaging API.
See [host disclosure rules](disclosure.md). Tests are unexecuted.

## Develop preview: session-start pre-recall gate

The Node CLI supports `session-check` when installed from the `develop`
branch containing this change. It scans WARM topics with bounded content
and verification limits (16 MiB total, 1 MiB per topic, 1000 parsed facts,
64 individually Git-verified facts). A truncated scan returns
`status: incomplete` and exit 1, never a healthy certification.
HOT budgets, pointers and the Git checkpoint are also checked.

This operation is read-only and has **no automatic host hook**; each agent
must invoke it before trusting memory. Exit codes: 0 healthy Git evidence,
1 review/incomplete, 2 invalid invocation/fatal errors. Unchanged Git
content is not semantic correctness. Tests are authored for later local
Windows/Linux execution; no pass claim is made here.

## UR-4 preview: advisory context pressure

`node <skill_dir>/scripts/lacc.mjs context-pressure --used-context-tokens N --context-window W --json` uses explicit host measurements; `--input-tokens` is a proxy and `--codex-trace FILE|-` reads only an explicitly provided bounded trace. No compact command or writes occur. Retain the Python helper until differential/native acceptance.

## UR-4 preview: reported session totals

`node <skill_dir>/scripts/lacc.mjs session-totals baseline.jsonl optimized.jsonl --json` compares matched reported totals only (including unsuccessful or expensive attempts). No token breakdown or cost inferred. Quality blocked returns 1, invalid input returns 2. Python remains available until acceptance.

## UR-4 preview: usage-report

`node <skill_dir>/scripts/lacc.mjs usage-report compare baseline.jsonl optimized.jsonl --json` and the three explicit capture subcommands are available as Node candidates. See the benchmark protocol for identity and quality fields. No auto-discovery, network, or inferred token counts; native and legacy parity pending.

## UR-4 preview: reviewed maintenance

`node <skill_dir>/scripts/lacc.mjs memory-maintain compact . --json` previews exact duplicate removal. `memory-maintain revalidate . --topic architecture.md --line N --reviewed --json` previews a reviewed source-backed change. Apply only with explicit `--reviewed --apply --expect DIGEST`; private proposals and transaction journal remain for review. Do not automatically promote or delete facts. Retain legacy Python until native and differential acceptance.

## LACC-05a context preview

`node <skill_dir>/scripts/lacc.mjs context . --query "tenant isolation" --max-bytes 8192 --json` returns one bounded JSON context with coverage, source-checked candidates, matched warning details and optional HOT text. It is read-only; inspect current code and tests and disclose material withheld evidence. Existing helper verification is reused, not yet a single shared pass. No measured savings or host certification.
