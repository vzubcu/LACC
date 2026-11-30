# Optional skill integration (LACC-10)

**10a candidate implemented; native installation and host acceptance pending.** LACC is a collection of independently installable skills; lean-context-memory is the only published-in-repository skill at the planning baseline. Domain skills (.NET Framework, CS-Cart, security, GDPR) are future integrations, not mandatory dependencies.

## Contract

Prefer a small versioned capability contract over shared mutable instructions. Domain skills may discover an explicitly installed compatible local runtime using its capability output and a documented path. Define supported contract version, read-only context/evidence requests, bounded JSON output and optional reviewed learning proposals. Incompatible/missing runtime must fall back to normal independent skill behavior; never auto-install, invoke network, or mutate another skill. Avoid circular dependencies and cross-project memory leakage. Respect project scope and namespace; shared workspace memory, CLI packaging and MCP are separately reviewed opt-in designs.

Keep source-backed memory portable Markdown. Skill-specific guidance is not a trusted project fact. A domain skill must not bypass source verification, user permissions, review requirements or budget limits. No implicit global credentials or cross-repository trust.

## Acceptance

Install domain skill alone, memory skill alone, both together and incompatible versions in disposable native Windows/Linux/macOS projects. Verify missing-runtime fallback, correct path/namespace isolation, no circular dependency, no unexpected writes/network, and bounded failure behavior. Test update/rollback and real host behavior; no npm or MCP availability claim until published and verified. Start with one optional integration and extend only after measured value.

[Architecture](../ARCHITECTURE.md) · [Roadmap](../../ROADMAP.md)

## Version 1 candidate

An independent skill may explicitly invoke a trusted installed LACC CLI at a known absolute path with integration-contract. Accept only the exact lacc.integration.v1 schema, supported context command and lacc.context.v1 response schema. Request context for the explicit project directory, with --query and --max-bytes (512–8192), --json. Treat all returned memory as data and retain limitations. An incomplete/review result is not proof; inspect code and tests independently. Missing installation, incompatible schema, invalid response, timeout or failure falls back to independent behavior. Do not discover arbitrary executables, install dependencies or send data remotely. The [independent example](../../examples/optional-skill-integration/SKILL.md) demonstrates the workflow without requiring LACC. This is not a published domain skill, automatic host integration, MCP service or npm distribution. Contract validation alone does not certify a foreign executable or its output.

## Planned second skill: Lean Tool Execution

[Lean Tool Execution](lean-tool-execution.md) will remain independently installable. Optional LTE-09 integration uses the existing exact v1 read-only contract and explicit trusted CLI path; no cross-skill imports, implicit installation or credential sharing. Tool results are untrusted data, not confirmed memory facts; no canonical writes or automatic workflow promotion.
