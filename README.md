<p align="center">
  <img src="docs/assets/lacc-banner.svg" alt="LACC — Lean Agent Capabilities Collection" width="100%">
</p>

<p align="center"><strong>Give AI coding agents a project memory they can verify.</strong></p>

<p align="center">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-28a98b"></a>
  <img alt="Node.js 22+" src="https://img.shields.io/badge/core-Node.js%2022%2B-43853d">
  <img alt="Git-backed memory" src="https://img.shields.io/badge/memory-Git--backed-3178c6">
  <img alt="Local-first" src="https://img.shields.io/badge/architecture-local--first-576b80">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#skill-catalog">Skills</a> ·
  <a href="#release-and-validation">Release status</a> ·
  <a href="ROADMAP.md">Roadmap</a>
</p>

## Stop rediscovering the same codebase

AI coding agents can spend valuable context rediscovering architecture, API contracts,
constraints and past decisions each time a new conversation begins. LACC provides
an open-source collection of portable agent skills designed to make that work
reusable, inspectable and grounded in the repository.

The first skill, **lean-context-memory**, gives agents a small working context
and a persistent store of source-backed project facts. It is a skill, not another
model, a hosted memory service or a replacement for your agent.

| Capability | What it does |
|---|---|
| Persistent project memory | Keep architecture, contracts, decisions and lessons across sessions. |
| Task-aware retrieval | Select relevant facts within a bounded context budget rather than load every note. |
| Source-backed trust | Check cited Git revisions and current source files before relying on remembered facts. |
| Safe maintenance | Detect stale sources, malformed facts and potential keyed conflicts; preserve unresolved evidence for review. |
| Local-first design | Core runtime uses Node.js built-ins and Git, with no required vector database, provider SDK or background service. |
| Agent interoperability | Shared instructions with native bridges for Codex, Claude Code, Gemini CLI and Roo Code. |

## Quick start

**Requirements:** Git and Node.js 22.20+ for the documented installer flow.
The bundled core runtime supports Node.js 22+; Bash, WSL and Python are not
required for its core commands. Advanced legacy maintenance and usage
measurement helpers may require Python or Bash.

From your project directory:

```bash
npx skills add vzubcu/LACC --skill lean-context-memory
```

Or choose your agent explicitly:

```bash
npx skills add vzubcu/LACC --skill lean-context-memory --agent claude-code -y
```

Use `codex`, `gemini-cli` or `roo` instead of `claude-code` as appropriate.
Add `-g` for a global installation, or `--copy` if symlinks are unavailable.
The default installs into the project. Review the installer destination.

Then ask the agent:

> Initialize lean-context-memory in this repository, populate it with reusable facts verified against the actual sources, and report pending checks.

Initialization prepares the memory structure and instruction bridges. It does
not automatically analyze the codebase or certify that memory is complete.

**Prefer the experimental build?** Deliberately install a reviewed
[`develop` snapshot](https://github.com/vzubcu/LACC/tree/develop) instead of the
default branch, ideally pinning the commit:

```bash
npx skills add https://github.com/vzubcu/LACC/tree/e0a7a69d64bf5d8c54dd64ec0bcf9512ef4dfed9 --skill lean-context-memory
```

Preview features are not part of the public `main` contract until promoted.
See the [installer commands reference](https://github.com/vercel-labs/skills/blob/main/docs/commands.md).

## How it works

<img src="docs/assets/memory-lifecycle.svg" alt="Recall relevant facts, verify sources, execute the task, then reconcile verified findings" width="100%">

LACC uses a structured, readable Markdown memory. The agent owns the semantic
review; the local helpers check format, provenance and freshness, not whether
every conclusion is true.

```text
memory/
├── ACTIVE_STATE.md          # Current task, checkpoint, open questions (HOT)
├── MEMORY_INDEX.md          # Compact navigation and critical invariants (HOT)
└── topics/                  # Selectively retrieved knowledge (WARM)
    ├── architecture.md
    ├── db-and-api.md
    ├── decisions.md
    ├── gotchas.md
    └── lessons.md
```

Each durable fact cites the source paths and checked Git revision. The following
is an illustrative format, not a fact about your project:

```markdown
- Public API uses UTC timestamps | source: `src/api.ts` | verified: `a1b2c3d`
```

The default recall budget is 8,192 UTF-8 bytes per read. HOT state and index
have separate size limits; disk storage caps are optional. A byte limit is
not a token measurement. Read more in the
[retrieval contract](skills/lean-context-memory/references/retrieval.md).

## Agent and runtime support

| Agent | Project instruction bridge |
|---|---|
| Codex | `AGENTS.md` |
| Claude Code | `CLAUDE.md` importing `AGENTS.md` |
| Gemini CLI | `GEMINI.md` |
| Roo Code | `.roo/rules/lean-context-memory.md` |

Windows, Linux and macOS (Intel and Apple Silicon) are target platforms.
Installation and generated bridges do not prove full host-specific behavior.
See [runtime capabilities](skills/lean-context-memory/references/runtime.md)
and the [native acceptance matrix on develop](https://github.com/vzubcu/LACC/blob/develop/docs/BASH_FREE_ACCEPTANCE_MATRIX.md).

### Local CLI

Replace `<skill_dir>` with the installed skill directory (or
`skills/lean-context-memory` in a repository clone). These core commands
are available on the public v3.2 line:

```powershell
node <skill_dir>/scripts/lacc.mjs capabilities
node <skill_dir>/scripts/lacc.mjs init . --agent claude
node <skill_dir>/scripts/lacc.mjs sync .
node <skill_dir>/scripts/lacc.mjs read .
node <skill_dir>/scripts/lacc.mjs search . --query "notification delivery" --json
node <skill_dir>/scripts/lacc.mjs health . --json
node <skill_dir>/scripts/lacc.mjs doctor . --json
```

There is no standalone published `npx lacc` package. Use the bundled script.
For existing projects, rerun `init` after updating the skill to refresh its
marked instruction blocks while preserving memory.

## Security and operational design

LACC is designed for source-controlled projects where traceability matters:

- Memory recall checks cited Git evidence; stale or conflicting facts are not
  silently treated as verified.
- The project remains in control of memory storage, access and sharing. Review
  Git ignore rules and sensitive content before sharing notes or usage traces.
- The core requires no additional cloud service, network requests or model API
  keys; the chosen host agent and package installer may use external services.
- Health and diagnostic commands do not prove semantic correctness, production
  delivery or security compliance. Review the actual code and tests.
- No autonomous background agent or automatic semantic fact writer is required.

See the [skill guide](skills/lean-context-memory/README.md) and
[maintenance reference](skills/lean-context-memory/references/maintenance.md)
for detailed contracts, budgets, revalidation and optional legacy tools.

## Skill catalog

| Skill | Focus | Availability |
|---|---|---|
| [lean-context-memory](skills/lean-context-memory/README.md) | Source-backed memory, retrieval and reviewed maintenance | Available |
| .NET development | Architecture and engineering workflows | Planned |
| Security and compliance | Specialist review and evidence workflows | Planned |

Every skill is independently installable under `skills/<name>/`.
The catalog is not tied to one AI provider or programming language.

```bash
npx skills add vzubcu/LACC --list
npx skills update lean-context-memory -p -y
```

Use `-g` instead of `-p` for a global update.

## Release and validation

| Channel | Scope | Status |
|---|---|---|
| [main](https://github.com/vzubcu/LACC/tree/main) | Public v3.2 core, source-backed memory and diagnostics | Public distribution; full native OS/host matrix not certified |
| [develop](https://github.com/vzubcu/LACC/tree/develop) | Bash-free runtime migration, session freshness, dependency-aware impact, multi-agent handoff and task-end memory reconciliation | Experimental, validation pending |

### Engineering preview

The following commands are available on **develop**, not assumed available
on a default `main` installation:

```powershell
node <skill_dir>/scripts/lacc.mjs session-check . --json
node <skill_dir>/scripts/lacc.mjs reference-scan src/api.ts sendMessage
node <skill_dir>/scripts/lacc.mjs signatures src/api.ts
node <skill_dir>/scripts/lacc.mjs task-end-review . --json
```

Preview capabilities include bounded native exploration, evidence-aware stale
memory checks, agent handoffs and a read-only task-end inventory to support
agent-led corrections. They are not compiler-grade semantic analysis, an
automatic learning hook or a guarantee of agent compliance.

**Validation record:** Native Windows and Ubuntu WSL2 runs passed 27 Node
suites and the installer smoke at an earlier candidate SHA in
[PR #46](https://github.com/vzubcu/LACC/pull/46). WSL2 is supplementary,
not independent native Linux acceptance. ML-1's initial Windows regression
failed in its test fixture; [PR #49](https://github.com/vzubcu/LACC/pull/49)
contains the fix. No successful post-fix native run is recorded here.
Native macOS/Linux and full real-host acceptance remain open.

- [Release gate](https://github.com/vzubcu/LACC/blob/develop/docs/VALIDATION_GATE.md)
- [Native validation runbook](https://github.com/vzubcu/LACC/blob/develop/docs/CONSOLIDATED_VALIDATION_RUNBOOK.md)
- [ML-1 operating contract](https://github.com/vzubcu/LACC/blob/develop/skills/lean-context-memory/references/task-end-reconciliation.md)
- [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

## Measuring efficiency — not guessing savings

LACC is designed to reduce repeated discovery. **A general token-saving
percentage has not been established.** We compare matched tasks using the
same model, agent settings and acceptance checks, with cold-start and
memory maintenance costs accounted for.

The optional benchmarking tools can import real provider usage, Codex CLI
JSONL traces and supported JetBrains per-session totals. JetBrains AI Credits
and context-window percentages are not token counts. Results must include
quality checks and unsuccessful or more expensive runs.

[Benchmark protocol](skills/lean-context-memory/references/benchmark.md) ·
[Benchmark plan](benchmarks/README.md)

## Contributing

Help improve reliable memory for AI agents. Reproduce a bug, propose a
small feature, test the preview on a native host, or contribute a PR.

- [Open an issue](https://github.com/vzubcu/LACC/issues/new)
- [Contributing guide](CONTRIBUTING.md)
- [Native Linux/macOS testing request](https://github.com/vzubcu/LACC/issues/47)

Run the relevant local tests before claiming a feature is validated. Core
test suites are separate from real-host behavior and usage measurements.

If LACC is useful to you, consider starring the repository to support its
development.

**License:** [MIT](LICENSE).
