"""Availability guard for tests of the retained POSIX Bash compatibility layer.

The Node CLI has its own native regression suites. An unavailable/denied Bash
may skip *only* legacy shell tests; it must not turn them into PASS.
"""
import functools
import atexit
from pathlib import Path
import shutil
import tempfile
import os
import subprocess
import unittest


@functools.lru_cache(maxsize=1)
def legacy_bash_available():
    try:
        result = subprocess.run(
            ["bash", "-c", "printf LACC_BASH_OK"],
            capture_output=True, timeout=5,
            env=dict(os.environ, GIT_TERMINAL_PROMPT="0"),
        )
        return result.returncode == 0 and result.stdout == b"LACC_BASH_OK"
    except (OSError, subprocess.TimeoutExpired):
        return False


def require_legacy_bash(case):
    if not legacy_bash_available():
        case.skipTest("Legacy Bash execution unavailable; native Node tests are mandatory; "
                      "POSIX shell parity must run separately on Linux/macOS")

@functools.lru_cache(maxsize=1)
def legacy_tools():
    """Stage an isolated historical layout for explicit migration tests only.

    The archived scripts remain byte-identical. The current Node CLI, templates
    and SKILL.md are copied into the temporary fixture to exercise the historical
    bootstrap bridge against the current Node implementation. Never modify the
    checkout or install the legacy files into a user project.
    """
    root = Path(__file__).resolve().parents[1]
    temp = tempfile.TemporaryDirectory(prefix="lacc legacy baseline ")
    atexit.register(temp.cleanup)
    skill = Path(temp.name) / "lean-context-memory"
    shutil.copytree(root / "skills/lean-context-memory", skill,
                    ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    shutil.copytree(root / "legacy/ur4/scripts", skill / "scripts",
                    dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    return skill / "scripts"
