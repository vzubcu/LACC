# UR-4 historical migration baseline — not an installable skill

The 18 Python/Bash scripts in this directory are **archived**, not part of
`skills/lean-context-memory`. Their source bytes and Git modes are preserved
from commit `e98ae971692c1ed510c9f041e91f2214aff1eb04`. No SKILL.md is present here: do not install this directory
or run these scripts in production. The active skill is Node.js + Git only.

The opt-in `node tests/run_consolidated.mjs --legacy` still runs the
cross-runtime comparison and historical Python tests. Python bootstrap fixtures
construct a temporary overlay of the current skill and archived wrappers;
this is not an installed-user workflow. The original full baseline is
available at the pinned commit. Final deletion of this archive requires
reviewed migration evidence, native acceptance and explicit retirement.

The historic GitHub workflow is unchanged by the local-only policy. Its Python
installer adapter now verifies the current Node payload instead of invoking
removed installed scripts. The Node installer is the recommended local path.
