# Native Node-only validation runbook — UR-4 M5e

**Status: IMPLEMENTATION CANDIDATE, NOT CERTIFIED.** All current tests use Node.
No hosted runs are needed. Do not mistake authored tests for executed evidence.

## Freeze and run

Use the same clean Git SHA on real Windows, Linux and macOS. WSL and containers
are supplementary. Node 22.20+ (24 recommended), Git and approved npm access
are needed for the pinned external installer.

```sh
git fetch origin
git switch develop
git pull --ff-only origin develop
git status --short
git rev-parse HEAD
node --version
git --version
node tests/run_consolidated.mjs --installer
```

The default runs all discovered Node suites, with `--node-only` and
`--bash-free` retained as aliases. No Python probes or calls. The retired
`--legacy` option is rejected, not treated as success. Reports are stored in
private temp directories outside the checkout. Review redacted report.json
and failed-suite logs; report errors, skipped cases and version details.
An incomplete installer exits 3 and is not PASS. A dirty checkout blocks the run.
`legacy_check: NOT_RUN` is historical report metadata, not a parity verdict.

## Installer and corporate proxy

Run `node tests/install_smoke.mjs --offline-local` for supplementary local
copy/runtime validation, with no npm/network access. This is NOT external
installer acceptance. Real installer smoke uses pinned skills@1.7.4 in
disposable directories, including copy/link mode. For exact remote catalog
comparison run on a matching clean checkout:

```sh
node tests/install_smoke.mjs --remote-source https://github.com/vzubcu/LACC/tree/COMMIT_SHA
```

For proxy diagnostics use `node tests/install_smoke.mjs --proxy-diagnostics`.
Only on Windows, opt in to `--windows-system-proxy` or
`--prefer-windows-system-proxy` when the latter is justified by diagnostics.
These affect only an isolated installer child, never weaken TLS or disclose
credentials. Network, auth, TLS or link privilege failures are UNVERIFIED.

## Aggregate actual native evidence

On the same clean SHA, with reports stored outside the checkout:

```sh
node tests/aggregate_node_only.mjs /private/windows.json /private/linux.json /private/macos.json
```

All suites, counts, exit codes, installer results, clean state and SHA must
match. Aggregation is operator-reported evidence, not independent attestation.
Real agent response/security review and the retirement ledger remain mandatory
for certified release; the tool always returns release_gate NOT_PASSED.

## Historical migration evidence

The old Python/Bash executable oracle and its tests remain at
[the pinned historical commit](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960), not in the active checkout.
Recover or examine it only in a separate disposable checkout if needed.
The [retirement ledger](LEGACY_RETIREMENT_LEDGER.md) preserves pending assertion
review. Historical outputs never imply the current Node candidate passed.

See [the validation gate](VALIDATION_GATE.md) for host answer and security
requirements. Keep private logs out of Git and public issues.
