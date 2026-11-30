# Release and validation

## Develop — UR-4 M5e candidate

The owner authorized completing implementation before the final consolidated
test phase. Python/Bash executable sources and the old test harness are
removed from the current checkout; historical sources and test methods
remain in [Git history](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960). The active runner, installer and existing
validation workflow use Node. Native validation and the 135-method historical
assertion review remain outstanding. Do not claim full behavioral parity,
real-agent acceptance or token savings. No v4 version/tag is published.

Main remains the prior v3.2 preview, rollback reference
`e33b17ed284847d85a39890d6ca6ec51da1caf36`.
Follow the [native runbook](CONSOLIDATED_VALIDATION_RUNBOOK.md),
[validation gate](VALIDATION_GATE.md) and [retirement ledger](LEGACY_RETIREMENT_LEDGER.md).
Track results in [issue #72](https://github.com/vzubcu/LACC/issues/72).
Historical release records remain [here](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960/docs/RELEASE_STATUS.md).

## Develop — LTE offline candidate

See [LTE acceptance ledger](architecture/lte-acceptance.md). 51 isolated LTE tests and synthetic benchmark executed on Linux container Node 22.16.0; full repository/native/installer/host acceptance pending. The second skill remains develop-only; real MCP transport, external writes and arbitrary-code isolation are not certified. No real token/cost savings evidence.

LTE-06b adds the explicit SDK bridge (9 isolated mock tests PASS); prior 51-test result is historical. Full regression, actual SDK smoke, native matrix and host acceptance pending. No main promotion.
