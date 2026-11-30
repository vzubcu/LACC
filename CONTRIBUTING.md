# Maintaining LACC

Please follow our [code of conduct](CODE_OF_CONDUCT.md) and use the [security policy](SECURITY.md) for vulnerability reporting. Use the [issue forms](https://github.com/vzubcu/LACC/issues/new/choose) for bugs, feature proposals and native validation reports. Never include real private memory or customer source in evidence.

LACC means Lean Agent Capabilities Collection: portable skills for AI agents. Skills may
cover different languages and domains; each catalog entry must state its actual requirements
and supported operations. Keep planned skills separate from available entries. Use stable,
domain-specific skill names, independent of the repository's brand.

Keep each distributable skill under `skills/<unique-name>/`. Its SKILL.md frontmatter
must contain the matching `name` and a clear `description`. Keep runtime scripts,
templates and documentation used by the skill inside that directory, using relative
paths. Do not depend on files elsewhere in this repository at runtime.

Treat [ROADMAP.md](ROADMAP.md) as the current prioritized product plan,
not a release declaration. Distinguish code existence, local tests, real-agent
pilot checks and independently measured usage results. Link new feature PRs
to a roadmap milestone and revise the status only after evidence-backed
acceptance criteria are satisfied. Do not confuse historical
`docs/superpowers/plans/` implementation plans with current roadmap.

Keep tests and contributor/design documentation outside distributable directories.
Do not add a root SKILL.md: installers may stop discovery at that file and hide the catalog.
Add each new skill to the root README catalog and provide installation/behavior tests
appropriate to its requirements. Do not copy existing skill resources into another directory
just to create a second installation format.

**Branching:** submit new feature/fix PRs against `develop`, not `main`.
Use [the consolidated acceptance checklist](docs/VALIDATION_GATE.md) for the
later local test phase. Do not mark authored regression tests as executed.
Changes may be integrated into develop before the consolidated local
validation phase, but must remain marked **validation pending**. Promote
`develop` to `main` only after the [validation gate](docs/DEVELOPMENT_WORKFLOW.md)
passes and the owner approves, except for a specifically documented owner-authorized early distribution. See [release status](docs/RELEASE_STATUS.md). Do not trigger hosted GitHub Actions during local integration; the existing validation workflow is now Node-only.

Run the Node runtime tests from the repository root, without Bash or Python:

```bash
node --test tests/test_node_runtime.mjs
```

If native Windows tests appear hung, run a single test or enable subprocess
diagnostics. The test harness uses a 15-second Git subprocess timeout and a
30-second Node CLI subprocess timeout; production Git checks are also bounded
to 30 seconds and disable interactive credential prompts.

```powershell
node --test --test-reporter=spec --test-name-pattern="init, idempotence" tests/test_node_runtime.mjs
$env:LACC_TEST_DEBUG="1"
node tests/test_node_runtime.mjs
Remove-Item Env:LACC_TEST_DEBUG
```

A `Git command timed out` or `Subprocess failed` result indicates an
environment problem or a tool defect requiring inspection, **not** a passing
test. Capture the last printed command, exit status and stderr; do not run
GitHub Actions to resolve the issue.

These tests create disposable local Git repositories. They test the
Node-only core and do not require a service, WSL or cloud runners.
Windows-native tests still need independent execution on a Windows host.

The previously skipped Windows case now locates the real `git.exe` and tests
Node recall with only its directory on PATH (no Python/Bash directories).
The Node suite also verifies that an unavailable Git executable **cannot**
produce a trusted memory fact.

Run the complete active test suite and installer from a clean checkout:

```sh
node tests/run_consolidated.mjs --installer
```

The external installer requires Node 22.20+, npm, Git and approved network
access to pinned skills@1.7.4; runtime uses Node built-ins and Git only.
The smoke test exercises copy and link installs into disposable projects.
For exact remote catalog comparison use `node tests/install_smoke.mjs --remote-source https://github.com/vzubcu/LACC/tree/COMMIT_SHA` on the clean matching SHA. Offline local copy is supplementary, not external installer evidence.
The historical Python/Bash oracle remains in [Git history](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960).
No current command requires it. Review the [retirement ledger](docs/LEGACY_RETIREMENT_LEDGER.md) before claiming complete behavioral parity.
No `npx lacc` package is published.

Before releasing a path migration, document old and new paths and rerun initialization
against an existing fixture to check that user memory and unrelated instructions survive.

## Renaming the repository

The catalog title and individual skill names are independent of the GitHub repository name.
The current source is `vzubcu/LACC`; use that shorthand in installation examples and links.
Keep installed names such as lean-context-memory stable when changing the catalog URL.
Rename the existing repository in GitHub settings, then update installation examples and
repository references together. Do not replace working source URLs with a proposed destination
before that destination exists. Test installation from the new shorthand before promoting it.

GitHub redirects existing repository traffic and Git clone/fetch/push operations after a rename;
see [GitHub's rename guidance](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository).
Existing installer lock metadata may still name the old source. Test updates for both install
scopes; if rebinding is needed, reinstall from the new source into the same scope/agents.
Preserve customizations and project memory. Do not recreate the old repository name while
depending on its redirect, because doing so removes that redirect.
