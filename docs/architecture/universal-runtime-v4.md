# Universal Runtime 4.0 — active Node-only architecture

**Status: M5e implementation candidate; parity and native release validation pending.**

- Required runtime: Node.js 22+ built-ins and Git for trusted source evidence.
- Installer: Node 22.20+, npm and pinned skills@1.7.4 (Node 24 recommended).
- No Python, Bash, WSL, external daemon or provider API requirement for active CLI commands.
- Native agent manual fallback when Node/Git is unavailable must disclose unverified evidence.

The [command inventory](../../tests/fixtures/universal-runtime-v4-inventory.json)
records 18 historical source blobs: 16 executable mappings, 2 library reviews.
The files and 135 historical Python test methods remain recoverable from
[Git history](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960), not present in the current checkout.
The [retirement ledger](../LEGACY_RETIREMENT_LEDGER.md) preserves remaining review.

## Implementation work packages

| Stage | Scope | Status |
|---|---|---|
| M0–M4 | Command mappings, native exploration, maintenance and usage imports | Implemented candidates |
| M5a–M5b | Node default and installed payload isolation | Implemented |
| M5c | Reviewed-write safety and critical regression tests | Implemented |
| M5d | Native Node-only evidence aggregation | Implemented |
| M5e | Source retirement, Node-only tests and installer workflow | Implemented candidate |
| Acceptance | Native suite/installer, assertion review, security, real agents | UNVERIFIED |

Exact Python AST is not provided. Reference-scan is lexical candidate discovery,
not dependency-impact or a semantic graph. Context and usage imports consume
explicit bounded files/streams, not automatic discovery. Reviewed maintenance
is recoverable/cooperative, not filesystem-wide atomic; never apply unreviewed
facts. See the active skill references for detailed interfaces.

The historical architecture and work packages are [preserved here](https://github.com/vzubcu/LACC/tree/4dfe286d803b97fcaaa9daecbdd7a3e4ebb2c960/docs/architecture/universal-runtime-v4.md).
No v4 tag, release certification or token savings claim before evidence.
