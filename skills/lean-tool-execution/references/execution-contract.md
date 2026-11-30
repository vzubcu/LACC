# LTE-01 versioned contracts

`capabilities` returns JSON `lte.capabilities.v1` (runtime facts, host declaration evidence, implemented/planned commands, deny-by-default policy and unverified acceptance). `route` returns `lte.route.v1`, advisory only. Exit 0 means successful local inspection/advice, not authorization or execution; exit 2 means invalid or unavailable input. Output <=8192 UTF-8 bytes.

Optional `lte.host.v1` manifest must contain exactly schema, host and features. Host is one of claude-code, codex, gemini-cli, opencode, roo-code, cursor, rider, chatgpt, other, unknown. Features: nativeTools, toolSearch, programmaticCalling, isolatedCode. Each is unknown, configured, advertised or unsupported. No tested status accepted from declarations. See templates/host.example.json.

Local manifest input <=32768 bytes, depth <=24, <=10000 visited nodes, strict UTF-8; no unsafe object keys or nonfinite/unsafe integer numbers. Current project scope only; symlink and non-regular file refusal. Duplicate JSON keys are rejected, including escaped equivalent spellings. Catalog digests use deterministic key ordering; they are snapshot identifiers, not approval tokens. Plan approval contracts remain future work. File checks are best-effort and not an OS sandbox or defense against concurrent hostile filesystem changes.

Routing thresholds (<=3 tools and <=8192 estimated result bytes) are provisional guidance, not a performance benchmark. Large tasks with declared native optimizations should evaluate actual host support; otherwise manual bounded native tools. No tool dispatch.

LTE-02 catalog commands use [catalog contract](catalog.md). Capabilities schema stays v1; stage and implemented commands change.
