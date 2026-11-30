# LACC documentation

Choose the guide that fits your task. The public README focuses on what LACC offers and how to get started; implementation details and validation evidence live here.

| Guide | Start here for |
|---|---|
| [Getting started](GETTING_STARTED.md) | Installation, updates, supported agent bridges, local CLI |
| [Memory architecture and safety](MEMORY_GUIDE.md) | HOT/WARM storage, fact format, source provenance, context budgets, security |
| [Release and validation](RELEASE_STATUS.md) | Public versus preview features, native acceptance and release gates |
| [Benchmarking](BENCHMARKING.md) | Real usage measurements, A/B experiments, quality checks |
| [Demonstration](DEMO.md) | Reproducible CLI recall and source drift, genuine agent recording guide |
| [Publishing](PUBLISHING.md) | Static site and social preview setup |
| [Skill guide](../skills/lean-context-memory/README.md) | Detailed skill operations, migration and Node-only helpers |

## Engineering references

[Architecture overview and future contracts](ARCHITECTURE.md) distinguish integrated code from planned context, verification, learning and skill integration.

Engineering contracts for the integrated runtime:

- [Bash-free migration](BASH_FREE_RUNTIME_MIGRATION.md)
- [Universal runtime parity inventory](architecture/universal-runtime-v4.md)
- [Task-end reconciliation](../skills/lean-context-memory/references/task-end-reconciliation.md)
- [Native validation runbook](CONSOLIDATED_VALIDATION_RUNBOOK.md)
- [Development and release workflow](DEVELOPMENT_WORKFLOW.md)

[Roadmap](../ROADMAP.md) · [Changelog](../CHANGELOG.md) · [Contributing](../CONTRIBUTING.md) · [Security](../SECURITY.md) · [Code of conduct](../CODE_OF_CONDUCT.md) · [Project home](../README.md)

## Planned second skill

- [Lean Tool Execution — architecture, roadmap and acceptance](architecture/lean-tool-execution.md) (LTE-01 foundation on develop; public release pending).
