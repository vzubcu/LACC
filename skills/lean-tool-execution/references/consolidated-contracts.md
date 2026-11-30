# Consolidated offline candidate

## Self-contained demonstration
node scripts/lte.mjs demo: 10000 synthetic rows, filter open, count 5000. No fixture file, memory dependency, network or external tool. The installer smoke now invokes this command in the installed skill. External pinned installer still needs actual execution.

## Explicit registry
workflow store --file PLAN --catalog CATALOG --policy POLICY --receipt RECEIPT --expect RECEIPT_DIGEST validates the reviewed fixture plan and stores only its immutable digest-addressed receipt under the current project's .lte-workflows directory. No plan bodies, args or tool data. This command is the only opt-in local write; no automatic promotion. workflow list returns bounded receipt metadata, no approval inference. For reuse supply the original plan/policy/catalog and --receipt .lte-workflows/DIGEST.json --expect PLAN_DIGEST. To roll back select earlier files and reverify. Exclude .lte-workflows from version control manually if needed. Use synthetic plans and a private project; POSIX group/world permissions refused, Windows ACLs are operator responsibility. Exclusive file creation prevents overwrite; partial records are rejected on read. No hostile filesystem race, authenticated review, multi-writer inventory atomicity or power-loss durability guarantee.

## Optional memory candidates
memory inspect remains metadata-only. Explicit memory context --contract CONTRACT --context CONTEXT [--max-bytes 512..8192] returns at most 3 complete ready export candidates within serialized byte budget. Never HOT or raw warning text. Caller authorizes the selected export and fact disclosure; no general DLP. Facts remain untrusted, source verification by LTE not performed; omitted candidates disclosed. Fall back independently if incompatible or incomplete.

## Write approval simulation (LTE-07a)
Library lte-write-simulation.mjs is synthetic-only. Intent digest binds connector/catalog/schema revisions, exact literal args, tool, destination and non-destructive effect. Explicit simulated approval with expiry and replay guard; pending recovery becomes unknown_effect, never auto retry. Journal is in-memory only; cannot authorize or dispatch a real write, no crash-durable external audit. No CLI live write route. Real write host approval, durable dispatch journal and upstream idempotency remain unimplemented.

## Native code execution (LTE-10)
Route is advisory only. Prefer the actual host's native optimization if supported and authorized; declarations are not proof. Do not execute generated JS via VM, shell or worker as a substitute for genuine isolation. No arbitrary-code adapter certified or shipped. Optional sandbox implementation needs an independently validated host and isolation boundary.

## Validation
51 isolated LTE tests passed on Linux container Node 22.16.0; exact tested runtime/test blobs checked. The source-copy demo is not the pinned skills installer or native agent test. See acceptance checklist in the repository.
