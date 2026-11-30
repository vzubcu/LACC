# Bash-free runtime migration — historical design

The original migration audit, shell command mappings and compatibility risks
are preserved [at the pre-retirement Git commit](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960/docs/BASH_FREE_RUNTIME_MIGRATION.md).

Current status: UR-4 M5e removes the historical runtime and test executables
from the checkout. Node commands are the only active path. Exact Python AST
is unavailable; strict requests fail closed. The [retirement ledger](LEGACY_RETIREMENT_LEDGER.md)
records the still-open assertion review; use the [native validation runbook](CONSOLIDATED_VALIDATION_RUNBOOK.md)
for current acceptance. Implementation is not release certification.
