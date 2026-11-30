# Release and validation

## Develop candidate — UR-4 M5d

PRs #75–77 isolated the active Node runtime and added reviewed-write safety. The M5d candidate adds Node-only native report aggregation. Four isolated tests of this aggregator passed on Linux container Node 22.16.0 (synthetic reports, not native acceptance). The full integrated regression and installer reports are still required on the actual clean candidate SHA. The historical archive, legacy workflow and retirement ledger remain; main unchanged.

## Develop candidate — UR-4 M5b

The public main preview is unchanged. Develop isolates the 18 original legacy files outside the installed skill; archive blob IDs are recorded in the inventory. New Node regression fixtures and installer assertions are authored, with full local/native validation pending. Historical `--legacy` remains opt-in and exact AST is not available in the active runtime. Final archive retirement and test parity remain open.

## Current public preview — LACC-02–10 (2026-11-30)

**Owner-authorized early distribution; validation incomplete.** The owner requested merging the integrated candidate into main and testing that public snapshot locally afterward. The feature baseline is `73f609463e2fc7a7d8497c3a60cc596041ac31c4` (PRs #57–71); the promotion includes this documentation update. Pin the actual main HEAD for the next test round. The previous public main `485ac0d1fcb0759dea5aa69cf6db53d8ff32bfd0` is the immediate rollback reference (not a certified release).

All ten roadmap directions have initial implementations, not completed acceptance. All 16 legacy executable mappings have Node candidates, with two legacy library reviews and differential parity outstanding. Isolated Linux-container tests were reported for selected modules; the full suite, supported Node version, native OS matrix, installer and actual agent answers remain unverified for this candidate. No new test result is implied by this promotion. Experimental maintenance writes should only be tested against disposable fixtures until validated. Existing default workflows and legacy scripts remain available. No automatic promotion of memory, no general savings claim and no new version or tag.

Track regressions and remaining scope in [issue #72](https://github.com/vzubcu/LACC/issues/72). Roll back through a reviewed revert, not a force push; preserve user memory and private backups. Prior distribution evidence below is historical.

## Public distribution — 2026-11-30 integration

**Status: available on main; validation incomplete.** The owner explicitly
authorized synchronizing the complete develop implementation to main before
the outstanding acceptance results are available. This is an early public
distribution of the existing `lean-context-memory v3.2` skill, not a
certified Universal Runtime 4.0 release. No test result is inferred from
the merge, and no release tag or new version number is implied.

| Channel | Scope |
|---|---|
| [main](https://github.com/vzubcu/LACC/tree/main) | Default installation; core memory, Bash-free runtime additions, session freshness, dependency-aware diagnostics, handoffs, ML-1 and UR-4 inventory |
| [develop](https://github.com/vzubcu/LACC/tree/develop) | Integration branch for subsequent changes |

The public runtime includes:

```powershell
node <skill_dir>/scripts/lacc.mjs session-check . --json
node <skill_dir>/scripts/lacc.mjs reference-scan src/api.ts sendMessage
node <skill_dir>/scripts/lacc.mjs signatures src/api.ts
node <skill_dir>/scripts/lacc.mjs task-end-review . --json
```

These tools remain bounded and advisory. Git freshness is not semantic
truth; reference discovery is not a compiler-grade call graph; ML-1 is
not an automatic learning hook. Optional legacy helpers remain available.

## Planning baseline (LACC-01)

At the audit on 2026-11-30, main and develop both pointed to `485ac0d1fcb0759dea5aa69cf6db53d8ff32bfd0`.
The revised roadmap defines future work; it adds no runtime capability or test evidence.
Use the exact current candidate SHA when coordinating new acceptance runs;
[issue #47](https://github.com/vzubcu/LACC/issues/47) historical results remain historical.
No GitHub Release or new version is implied. See [architecture](ARCHITECTURE.md).

## Evidence and outstanding acceptance

| Scope | Evidence |
|---|---|
| BF runtime | Earlier native Windows and Ubuntu WSL2 runs reported 27 Node suites and installer smoke PASS at the PR #46 candidate. WSL2 is supplementary, not independent native Linux. |
| ML-1 | Initial native Windows run: 3/5 targeted tests passed; 27/28 Node suites passed. Both ML-1 failures occurred in fixture checkpoint setup. PR #49 corrects the fixture; post-fix execution remains unverified. |
| UR-4/M0 | Static inventory reconciled against 18 legacy scripts (12 candidate mappings, 4 gaps, 2 library reviews). Executable differential and regression results remain pending. |
| Full native matrix | Current same-SHA Windows/Linux/macOS acceptance, real-agent host checks, and installer parity remain open. |
| Usage efficiency | No general real-model token-saving result established. |

The source integration candidate was
`8055856b77dd44a5551675d78f86f3a21c51b310`, combining
`develop@dc0dcb8efe51bcbddec06970ee552098cf4bf0ea` and the previous public
`main@783247ee8632fa4f2281ca01bc7d67ed8f0568f8`.
The old main SHA is retained as a rollback reference. Existing installations
may intentionally pin that reviewed historical snapshot while the remaining
checks are completed. No force-push or history rewrite is needed.

The usual validation gate remains the standard for future certified releases.
Report regressions through the [issue forms](https://github.com/vzubcu/LACC/issues/new/choose);
use synthetic or sanitized evidence only.

- [Acceptance gate](VALIDATION_GATE.md)
- [Native validation runbook](CONSOLIDATED_VALIDATION_RUNBOOK.md)
- [Bash-free matrix](BASH_FREE_ACCEPTANCE_MATRIX.md)
- [UR-4 contract](architecture/universal-runtime-v4.md)
- [ML-1 operating contract](../skills/lean-context-memory/references/task-end-reconciliation.md)
- [Branch workflow](DEVELOPMENT_WORKFLOW.md)
- [Roadmap](../ROADMAP.md) · [Changelog](../CHANGELOG.md)

[Documentation index](README.md)
