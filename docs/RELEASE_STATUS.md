# Release and validation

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
Native macOS/Linux and full real-host acceptance remain open. UR-4/M0 [PR #41](https://github.com/vzubcu/LACC/pull/41) adds reconciled legacy inventory and differential tooling to develop, not proven parity. See the [UR-4 contract](https://github.com/vzubcu/LACC/blob/develop/docs/architecture/universal-runtime-v4.md).

- [Release gate](https://github.com/vzubcu/LACC/blob/develop/docs/VALIDATION_GATE.md)
- [Native validation runbook](https://github.com/vzubcu/LACC/blob/develop/docs/CONSOLIDATED_VALIDATION_RUNBOOK.md)
- [ML-1 operating contract](https://github.com/vzubcu/LACC/blob/develop/skills/lean-context-memory/references/task-end-reconciliation.md)
- [Roadmap](../ROADMAP.md) · [Changelog](../CHANGELOG.md)

[Branch workflow](https://github.com/vzubcu/LACC/blob/develop/docs/DEVELOPMENT_WORKFLOW.md) · [Documentation index](README.md)
