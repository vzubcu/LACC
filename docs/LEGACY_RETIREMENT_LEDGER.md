# M5e legacy retirement ledger

Source retirement on develop is authorized before final consolidated testing.
**This does not certify migration parity.**

The historical sources, all 135 test methods in 12 Python suites, the
cross-runtime differential harness, and the prior aggregators are preserved
at [commit 4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960). No Git history is rewritten.
The [test inventory](../tests/fixtures/legacy-test-inventory.json) lists the
135 methods and related Node suites. The [command inventory](../tests/fixtures/universal-runtime-v4-inventory.json)
records the 18 historical script blob IDs and mappings. All families remain
UNVERIFIED for assertion-level acceptance.

## Known limitations and remaining checks

- Exact Python AST is unavailable; strict requests fail closed, heuristic
  declaration candidates are not syntax proof.
- Node's stderr/exit-2 invalid-input behavior may differ from old health JSON.
- Bounded scan/diagnostic formats, exact quoting, interruption cleanup,
  POSIX permissions and token-accounting parity require reviewed evidence.
- Source-trust, maintenance, transaction rollback, retrieval and accounting
  regression cases have been ported; related coverage is not a proof of each
  old assertion. Review remaining cases against pinned sources, resolve or
  explicitly accept differences before certified release.
- Actual same-SHA native Windows/Linux/macOS, installer, security and real
  supported agent responses remain required.

The active checkout deliberately has no Python/Bash executables. Historical
tests are not silently marked passing and are not counted by the active runner.
If needed, inspect or execute the old commit in a separate disposable checkout;
do not treat that run as acceptance of the current SHA.

Follow the [native runbook](CONSOLIDATED_VALIDATION_RUNBOOK.md).
