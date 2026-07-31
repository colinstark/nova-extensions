# Extension anatomy

## Bundle layout

Nova language bundles contain `extension.json`, user documentation, license and
notices, icons, and `Syntaxes/`, `Queries/`, and `Completions/` directories.
Tree-sitter-only language extensions do not need a `main` script, activation
events, subprocess entitlements, filesystem entitlements, or network
entitlements. Elixir and Go may include a narrowly scoped `Scripts/` runtime
for optional format on save (`process` + readonly `filesystem` only). Erlang
stays runtime-free.

## Manifest rules

- `identifier` is the stable global extension ID.
- Set `min_runtime` to `"14"` in this repository.
- Use `["languages", "completions"]` for these extensions.
- Omit placeholder repository, bugs, and homepage URLs.
- Versions use dotted numeric strings accepted by Nova.

## Syntax XML

Each file contains one `<syntax name="…">` root with metadata, detectors,
indentation, comments, optional autoclosing pairs, and a `<tree-sitter>`
section. Query paths are relative to the bundle's `Queries/` folder.

Syntax names are also used by completions and Nova 14 language-server
definitions, so changing them is a compatibility break.
