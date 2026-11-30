# ADR — LTE-01 runtime and packaging

Decision: standalone Node ESM with built-in modules and no dependencies for the offline core. No shared imports from lean-context-memory, no npm install at invocation. Place manifests and resources inside the skill; contributor tests outside it. Use the existing skills installer for catalog distribution; native and independent install acceptance remains pending.

MCP transport is deliberately not selected or implemented at LTE-01. LTE-06 must evaluate an exact maintained official SDK version and schema validator, transport subset, supply-chain risk, packaging and lockfile. Do not hand-roll an entire protocol or OAuth to avoid dependencies. Any optional package must be explicitly provisioned and tested. Arbitrary-code sandbox adapters are separately gated.

Host capability evidence is explicit and conservative: observed Node runtime, unverified operator declarations and advisory routing, never a claimed working host bridge. Benchmark fixture design starts with small-tool negative controls and tool-heavy cases; actual token savings require matched real host usage.
