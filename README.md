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
  <a href="docs/README.md">Documentation</a> ·
  <a href="ROADMAP.md">Roadmap</a>
</p>

## Stop rediscovering the same codebase

LACC is an open-source collection of portable skills for AI coding agents.
Its first skill, **lean-context-memory**, helps agents reuse project knowledge
across conversations — with facts grounded in source code instead of an opaque memory store.

- **Persistent context:** retain architecture, decisions, constraints and lessons.
- **Relevant recall:** retrieve task-specific knowledge instead of loading everything.
- **Verifiable memory:** check Git evidence and flag information that needs review.
- **Local-first:** no additional memory server, vector database or model API keys required.

Designed for Codex, Claude Code, Gemini CLI and Roo Code across Windows, Linux and macOS.
Full native platform and agent-host acceptance is tracked separately.

## Public preview — validation pending

> The default `main` distribution includes the experimental LACC-02–10 candidates under explicit owner authorization. Full regression, native platform, installer and agent-host acceptance are pending. Use a disposable checkout for testing; do not run experimental memory-maintenance writes against valuable project memory. See [release status](docs/RELEASE_STATUS.md) and [acceptance issue #72](https://github.com/vzubcu/LACC/issues/72). No certified v4.0 release or measured savings is claimed.

## Runtime requirements

The Universal Runtime 4.0 candidate uses Node.js and Git only. Python and Bash executables and their test harness have been removed from the active checkout. Historical sources remain available in Git history. Node 22.20+ (Node 24 recommended) and npm/network access are required for external installer validation. Native validation, assertion review and release acceptance are pending; no exact Python AST parity is claimed.

## Quick start

With Git and Node.js 22.20+ installed, run from your project directory:

```bash
npx skills add vzubcu/LACC --skill lean-context-memory
```

Then ask your agent:

> Initialize lean-context-memory and populate project memory from verified sources.

[Installation and updates](docs/GETTING_STARTED.md) · [Agent compatibility](docs/GETTING_STARTED.md#agent-and-runtime-support)

## How it works

<img src="docs/assets/memory-lifecycle.svg" alt="Recall, verify, execute and maintain project memory" width="100%">

Your agent retrieves relevant project facts, checks evidence, completes the task
and maintains useful discoveries for the next session. Semantic verification
remains the agent's responsibility.

[Memory architecture and safety](docs/MEMORY_GUIDE.md) · [Try the demo](docs/DEMO.md)

## Skill catalog

| Skill | Status |
|---|---|
| [lean-context-memory](skills/lean-context-memory/README.md) — source-backed project memory | Available |
| [lean-tool-execution](skills/lean-tool-execution/README.md) — local discovery, deterministic workflows, optional client adapter and measurement | Experimental develop only |
| .NET development | Planned |
| Security and compliance | Planned |

[Explore the roadmap](ROADMAP.md) · [Architecture and candidate context/learning engines](docs/ARCHITECTURE.md)

## Documentation

| Guide | |
|---|---|
| [Getting started](docs/GETTING_STARTED.md) | Install, update, configure and use LACC |
| [Architecture and safety](docs/MEMORY_GUIDE.md) | Memory model, trust and privacy |
| [Release and validation](docs/RELEASE_STATUS.md) | Public and preview capabilities, acceptance evidence |
| [Benchmarking](docs/BENCHMARKING.md) | Measuring real efficiency without guessing token savings |

The default installer selects `main`, including the latest integrated runtime.
Newer capabilities remain validation-pending; see the [release status](docs/RELEASE_STATUS.md).
Use [`develop`](https://github.com/vzubcu/LACC/tree/develop) for future work in progress.
No general token-saving percentage or full native platform certification is claimed.

## Help shape LACC

Try the skill, share feedback, report bugs or contribute a PR.

[Open an issue](https://github.com/vzubcu/LACC/issues/new/choose) ·
[Contributing guide](CONTRIBUTING.md) ·
[Changelog](CHANGELOG.md) · [Security](SECURITY.md)

If LACC is useful to you, consider starring the repository to support development.

**License:** [MIT](LICENSE).
