# Nova extension workspace

This monorepo builds independently publishable Nova 14 language extensions for
Elixir, Go, and Erlang. Use the `nova-extension-development` skill in
`.agents/skills/nova-extension-development/` for any work involving manifests,
syntax XML, Tree-sitter parsers or queries, completions, Nova 14 tool registries,
testing, packaging, or releases.

## Non-negotiable project rules

- Target Nova 14 or newer. Do not add legacy `LanguageClient` JavaScript.
- Keep `Elixir.novaextension`, `Go.novaextension`, and
  `Erlang.novaextension` independently versioned and publishable.
- Treat `config/parsers.json` as the source of truth for parser versions, archive URLs, checksums, exported language names, and destinations.
- Build parsers with `scripts/build-parsers.sh`; do not commit downloaded source trees.
- Preserve upstream license notices in `THIRD_PARTY_NOTICES.md`.
- Keep fallback completions deliberately small: stable keywords, predeclared values/functions, common declaration forms, and indexed local symbols.
- Format on save is optional and on by default. Elixir uses `mix format` on
  stdin; Go uses toolchain `gofmt` on stdin. Do not bundle formatters or open a
  shell with interpolated paths. Erlang stays runtime-free.
- Language servers are **not** embedded in the extensions. Install for Nova with
  `scripts/install-expert-for-nova.sh` (Elixir) or
  `scripts/install-gopls-for-nova.sh` (Go) so the GUI PATH — and, for Expert,
  the `erl` wrapper — work. Expert hover/cross-file completion need
  `Engine initialized` in `.expert/expert.log`. Both extensions warn once on
  activation when their server is missing; keep that warning working, because
  the degradation is otherwise silent.
- Install scripts must EXTEND the launchd PATH via `launchctl getenv PATH`,
  never replace it, and must print an undo line.
- Test with the language server disabled before testing it enabled.
- Use a local Nova registry file for language-server work before considering an external registry contribution.
- Never open a PR, publish an extension or registry, create a release, or enable unattended updates without explicit user authorization.
- Before any external action, `scripts/validate.sh` must pass and `docs/LOCAL_ACCEPTANCE.md` must be completed in Nova 14.

## Main commands

```sh
scripts/build-parsers.sh
scripts/bootstrap-test-tools.sh
scripts/test-parsers.sh
scripts/test-fixtures.sh
scripts/build-registry.sh
scripts/check-versions.sh
scripts/validate.sh
scripts/package.sh
```

Networked scripts only run when explicitly invoked. They never update tracked
files, create commits, submit changes, or publish artifacts.
