# Memory architecture and safety

## How it works

<img src="assets/memory-lifecycle.svg" alt="Recall relevant facts, verify sources, execute the task, then reconcile verified findings" width="100%">

LACC uses a structured, readable Markdown memory. The agent owns the semantic
review; the local helpers check format, provenance and freshness, not whether
every conclusion is true.

```text
memory/
├── ACTIVE_STATE.md          # Current task, checkpoint, open questions (HOT)
├── MEMORY_INDEX.md          # Compact navigation and critical invariants (HOT)
└── topics/                  # Selectively retrieved knowledge (WARM)
    ├── architecture.md
    ├── db-and-api.md
    ├── decisions.md
    ├── gotchas.md
    └── lessons.md
```

Each durable fact cites the source paths and checked Git revision. The following
is an illustrative format, not a fact about your project:

```markdown
- Public API uses UTC timestamps | source: `src/api.ts` | verified: `a1b2c3d`
```

The default recall budget is 8,192 UTF-8 bytes per read. HOT state and index
have separate size limits; disk storage caps are optional. A byte limit is
not a token measurement. Read more in the
[retrieval contract](../skills/lean-context-memory/references/retrieval.md).

## Security and operational design

LACC is designed for source-controlled projects where traceability matters:

- Memory recall checks cited Git evidence; stale or conflicting facts are not
  silently treated as verified.
- The project remains in control of memory storage, access and sharing. Review
  Git ignore rules and sensitive content before sharing notes or usage traces.
- The core requires no additional cloud service, network requests or model API
  keys; the chosen host agent and package installer may use external services.
- Health and diagnostic commands do not prove semantic correctness, production
  delivery or security compliance. Review the actual code and tests.
- No autonomous background agent or automatic semantic fact writer is required.

See the [skill guide](../skills/lean-context-memory/README.md) and
[maintenance reference](../skills/lean-context-memory/references/maintenance.md)
for detailed contracts, budgets, revalidation and optional legacy tools.

## Further reading

- [Skill instructions](../skills/lean-context-memory/SKILL.md)
- [Runtime capabilities](../skills/lean-context-memory/references/runtime.md)
- [Memory doctor](../skills/lean-context-memory/references/self-healing.md)
- [Preview dependency analysis](https://github.com/vzubcu/LACC/blob/develop/docs/architecture/reverse-dependency-memory.md)
- [Preview task-end reconciliation](https://github.com/vzubcu/LACC/blob/develop/skills/lean-context-memory/references/task-end-reconciliation.md)

[Documentation index](README.md)
