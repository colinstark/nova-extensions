# Testing and release

Run `scripts/bootstrap-test-tools.sh`, `scripts/build-parsers.sh`,
`scripts/test-parsers.sh`, `scripts/test-fixtures.sh`,
`scripts/build-registry.sh`, `scripts/validate.sh`, and `scripts/package.sh`.
Parser tests run upstream corpora and compile every Nova query against the
exact pinned grammar. Fixture tests compile representative Elixir, Go,
Erlang, and Blood projects. The validator checks manifests, XML, query presence, completion XML,
parser architecture/export/linkage/signing, registry compilation, licenses,
and forbidden server-management code, then invokes Nova's native extension
validator when the installed Nova CLI is available.

Use fixtures under `fixtures/`. Disable older extensions claiming the same
syntax, activate each extension in Nova development mode, and complete
`docs/LOCAL_ACCEPTANCE.md`.

Test syntax-only behavior first, then LSP completion, hover, diagnostics,
formatting, definition, restart, disable, and crash fallback.

Local success does not authorize external action. Update versions/changelogs,
test packaged bundles, add real `bugs`, `homepage`, and `repository` manifest
URLs once their destinations exist, review notices and README claims, and
obtain explicit permission before publishing, releasing, or opening a PR.
