# Getting started

**Requirements:** Git and Node.js 22.20+ for the documented installer flow.
The bundled core runtime supports Node.js 22+; Bash, WSL and Python are not
required for its commands. Maintenance and usage reporting have Node candidates. Python/Bash are retained only for explicit migration differential review; exact Python AST is unavailable in the Node CLI.

From your project directory:

```bash
npx skills add vzubcu/LACC --skill lean-context-memory
```

Or choose your agent explicitly:

```bash
npx skills add vzubcu/LACC --skill lean-context-memory --agent claude-code -y
```

Use `codex`, `gemini-cli` or `roo` instead of `claude-code` as appropriate.
Add `-g` for a global installation, or `--copy` if symlinks are unavailable.
The default installs into the project. Review the installer destination.

Then ask the agent:

> Initialize lean-context-memory in this repository, populate it with reusable facts verified against the actual sources, and report pending checks.

Initialization prepares the memory structure and instruction bridges. It does
not automatically analyze the codebase or certify that memory is complete.

**Prefer a development snapshot?** Deliberately install a reviewed
[`develop` snapshot](https://github.com/vzubcu/LACC/tree/develop) instead of the
default branch, and pin a reviewed commit for reproducible testing. The following command selects the moving preview branch:

```bash
npx skills add https://github.com/vzubcu/LACC/tree/develop --skill lean-context-memory
```

The current integrated runtime is already on `main`; use `develop` for subsequent work in progress. Check [release status](RELEASE_STATUS.md) for outstanding validation.
See the [installer commands reference](https://github.com/vercel-labs/skills/blob/main/docs/commands.md).

## Agent and runtime support

| Agent | Project instruction bridge |
|---|---|
| Codex | `AGENTS.md` |
| Claude Code | `CLAUDE.md` importing `AGENTS.md` |
| Gemini CLI | `GEMINI.md` |
| Roo Code | `.roo/rules/lean-context-memory.md` |

Windows, Linux and macOS (Intel and Apple Silicon) are target platforms.
Installation and generated bridges do not prove full host-specific behavior.
See [runtime capabilities](../skills/lean-context-memory/references/runtime.md)
and the [native acceptance matrix](BASH_FREE_ACCEPTANCE_MATRIX.md).

### Local CLI

Replace `<skill_dir>` with the installed skill directory (or
`skills/lean-context-memory` in a repository clone). These core commands
are available in the public v3.2 distribution:

```powershell
node <skill_dir>/scripts/lacc.mjs capabilities
node <skill_dir>/scripts/lacc.mjs init . --agent claude
node <skill_dir>/scripts/lacc.mjs session-check . --json
node <skill_dir>/scripts/lacc.mjs sync .
node <skill_dir>/scripts/lacc.mjs read .
node <skill_dir>/scripts/lacc.mjs search . --query "notification delivery" --json
node <skill_dir>/scripts/lacc.mjs health . --json
node <skill_dir>/scripts/lacc.mjs doctor . --json
node <skill_dir>/scripts/lacc.mjs task-end-review . --json
```

There is no standalone published `npx lacc` package. Use the bundled script.
For existing projects, rerun `init` after updating the skill to refresh its
marked instruction blocks while preserving memory.

## Updating and discovering skills

```bash
npx skills add vzubcu/LACC --list
npx skills update lean-context-memory -p -y
```

Use `-g` for a global update. Preserve project memory, refresh marked instructions with `init`, and see the [skill setup guide](../skills/lean-context-memory/README.md) for migration and fallback details.

[Documentation index](README.md) · [Project home](../README.md)
