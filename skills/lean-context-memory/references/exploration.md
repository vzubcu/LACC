# Exploration helpers

**Node-only exploration preview:**

```sh
node <skill_dir>/scripts/lacc.mjs reference-scan src/checkout.ts publishCheckout --signal checkout.ready
node <skill_dir>/scripts/lacc.mjs signatures src/checkout.py --limit 40 --max-bytes 5000
node <skill_dir>/scripts/lacc.mjs ctx-slice build.log 100
```

`reference-scan` is a bounded heuristic candidate inventory, not a resolved
call graph. It uses `git ls-files` when possible and an incomplete
filesystem fallback otherwise, excludes common sensitive files and does
not follow symlinks. `signatures` reports heuristic declaration candidates without running Python; `--require-ast` fails closed. No complete Python syntax or nested-scope guarantee is claimed. Exact project-specific compiler semantics are out of scope.

Path-qualified import candidates rank ahead of explicit symbol/signal matches. Bare generic
stems such as index/utils/types are not treated as inbound references. Aliases, DI, re-exports
and dynamic resolution are incomplete: verify candidates with code, tests and narrower searches.
Output defaults to 40 references/5000 UTF-8 bytes; scan defaults to 5000 decoded files/16 MiB
read bytes, with a 1 MiB file cap. `--max-files`, `--scan-bytes`, `--limit`, `--max-bytes` and
repeatable `--exclude` globs are configurable. Inventory generation still enumerates filenames;
the scan caps bound content reads, not total filesystem traversal time.

The native inventory honors Git ignore rules; exclusions and resource limits disclose incomplete coverage. Known sensitive targets are refused. Multiline signatures, methods, decorators and dynamic declarations may require targeted source reads. Avoid publishing source extracts or private log paths.

```sh
node <skill_dir>/scripts/lacc.mjs ctx-slice build.log 100
some_command 2>&1 | node <skill_dir>/scripts/lacc.mjs ctx-slice - 100
```

Stdin is streamed in memory without writing a temporary log by default. `--keep`
explicitly saves stdin into a private file and prints its path on stderr; the caller owns its cleanup.
`--keep` applies only to stdin.
The helper preserves the first/last requested lines, with an omission notice. It bounds lines,
not bytes: narrow a giant single line separately. Set `pipefail` in the calling shell when the
upstream command's status must propagate. Truncation is not a substitute for checking failures.
