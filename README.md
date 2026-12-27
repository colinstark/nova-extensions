# Stark Nova language extensions

This monorepo contains Nova 14 language definitions for Elixir, Go, Erlang, and
Blood:

- `Elixir.novaextension`: Elixir, HEEx, and EEx.
- `Go.novaextension`: Go, `go.mod`, `go.work`, and `go.sum`.
- `Erlang.novaextension`: Erlang source, headers, escripts, OTP terms, and
  runtime configuration.
- `Blood.novaextension`: Blood source and package manifests.

All four extensions use pinned Tree-sitter parsers. They provide highlighting,
folding, symbols, indentation, comments, and a compact set of fallback
completions without a language server. Nova 14 language-server registry drafts
for Expert, gopls, ELP, and Blood live in `registry/`.

Read `AGENTS.md` before changing the repository. Build and validate locally:

```sh
scripts/build-parsers.sh
scripts/bootstrap-test-tools.sh
scripts/test-parsers.sh
scripts/test-fixtures.sh
scripts/build-registry.sh
scripts/validate.sh
```

Then follow `docs/LOCAL_ACCEPTANCE.md` inside Nova 14. Nothing in this
repository publishes extensions, creates pull requests, or enables unattended
updates.
