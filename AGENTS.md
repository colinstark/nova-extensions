# Nova extension workspace

This monorepo builds independently publishable Nova 14 language extensions for
Elixir, Go, Erlang, and Blood. Use the `nova-extension-development` skill in
`.agents/skills/nova-extension-development/` for any work involving manifests,
syntax XML, Tree-sitter parsers or queries, completions, Nova 14 tool registries,
testing, packaging, or releases.

## Non-negotiable project rules

- Target Nova 14 or newer. Do not add legacy `LanguageClient` JavaScript.
- Keep `Elixir.novaextension`, `Go.novaextension`, `Erlang.novaextension`, and
  `Blood.novaextension` independently versioned and publishable.
- Treat `config/parsers.json` as the source of truth for parser versions, archive URLs, checksums, exported language names, and destinations.
- Build parsers with `scripts/build-parsers.sh`; do not commit downloaded source trees.
- Preserve upstream license notices in `THIRD_PARTY_NOTICES.md`.
- Keep fallback completions deliberately small: stable keywords, predeclared values/functions, common declaration forms, and indexed local symbols.
- Format on save is optional and on by default. Elixir uses `mix format` on
  stdin; Go uses toolchain `gofmt` on stdin. Do not bundle formatters or open a
  shell with interpolated paths. Erlang stays runtime-free. Blood has no
  formatter.
- Language servers are **not** embedded in the extensions, and users must not
  have to run a script to make one work. Nova launches language servers with a
  login-shell PATH plus its own `Tools/bin`, even though Nova itself runs with
  `PATH=/usr/bin:/bin:/usr/sbin:/sbin`. Servers therefore reach `go`, `erl`,
  and `escript` unaided. Verify on a running server before theorising:
  `ps -Ewww -p <pid> | tr ' ' '\n' | grep ^PATH=`.
- The login-shell PATH comes FIRST and `Tools/bin` LAST, so a binary copied
  into `~/.local/bin` silently shadows Nova's managed install of the same name.
  Never copy a server binary into a PATH directory.
- ELP and Expert install from the local registry as `pkg:github` asset
  packages, through Nova's Tools UI alone. gopls is deliberately listed as a
  `pkg:golang` capability probe even though Nova 14.1 rejects that package type
  with `This version does not support the package type "golang"`. Keep manual
  Homebrew, mise, and `go install` instructions as the supported fallback; a
  manually installed gopls resolves from Nova's login-shell PATH.
- Blood's server is the compiler itself (`blood lsp`), so its registry entry
  deliberately has no package: a Nova-managed copy could differ from the
  compiler a project builds with.
- Blood's parser is generated from `editors/tree-sitter` in `anomalyco/blood`
  (`grammar_path` in `config/parsers.json`), because the generated mirror,
  `anomalyco/tree-sitter-blood`, lags the language. Blood is pre-alpha, so after
  upgrading it run `scripts/check-blood-grammar.sh [TAG]`; it should report no
  failures. If it does, move the pin to that release.
- Do not reintroduce an install script for any server. Both were deleted after
  they were shown to shadow the managed install rather than help it. User-
  facing warnings must point at Nova's Tools UI (Expert, ELP) or at a normal
  package-manager install (gopls) — never at a repo script.
- Expert hover/cross-file completion need `Engine initialized` in
  `.expert/expert.log`. All four extensions warn once on activation when their
  server is missing; keep that warning working, because the degradation is
  otherwise silent.
- A present binary is the weak half of readiness and must never be reported as
  success on its own. Expert was correctly installed throughout a multi-hour
  outage, and ELP was present while failing on every project because `rebar3`
  was missing. Readiness checks must also probe what the server shells out to:
  `rebar3` for ELP on a rebar3 project, `go` for gopls, `erl`/`elixir`/`mix`
  for Expert. Blood needs nothing else, but the check must run
  `blood --version` rather than only find the file.
- Bundles fall into three classes, enforced by `scripts/validate.py`:
  format-on-save bundles (`FORMAT_ON_SAVE_BUNDLES`), readiness-only bundles
  (`READINESS_ONLY_BUNDLES` — runtime code, but no formatter, commands, or
  tasks), and pure syntax bundles, which must have no `main`, no
  `entitlements`, and no `Scripts/`. Adding runtime code to a syntax bundle
  means registering it in one of the first two, not loosening the check.
- Nova launches every language server with `workdir: ""`, so the process
  inherits Nova's own cwd — `/`, which is read-only on macOS. There is no
  setting for this: there is no working-directory key in the registry schema, and
  an extension-launched `LanguageClient` gets `/` as well (both verified). A
  server that writes relative to cwd dies at startup with no log and no
  process, which is indistinguishable from never having been launched. Expert
  is affected (`{badmatch,{error,erofs}}`); ELP and Blood are not. Its registry
  `command` therefore changes directory through `/bin/sh -c`. Do not replace
  that with a wrapper on PATH, and drop it once Expert is fixed upstream.
- Nova reports the binary it resolved under Settings → Languages → *(language)*
  → *(server)* as `Location`. Read it before theorising: `not found` there
  means the command is unresolvable on Nova's PATH regardless of what the Tools
  UI shows. A dangling symlink earlier on PATH causes exactly that, and hides
  from `command -v`, which reports "not found" for a broken link rather than
  naming it — use `ls -l`.
- The Extension Console is the only place a server's exit reason appears. Read
  it before changing settings; every wrong theory in this repo's history came
  from guessing at a failure whose cause was already printed there.
- Test with the language server disabled before testing it enabled.
- Use a local Nova registry file for language-server work before considering an external registry contribution.
- Never open a PR, publish an extension or registry, create a release, or enable unattended updates without explicit user authorization.
- Before any external action, `scripts/validate.sh` must pass and `docs/LOCAL_ACCEPTANCE.md` must be completed in Nova 14.

## Main commands

```sh
scripts/bootstrap-test-tools.sh
scripts/build-parsers.sh
scripts/test-parsers.sh
scripts/test-fixtures.sh
scripts/build-registry.sh
scripts/check-versions.sh
scripts/check-blood-grammar.sh
scripts/validate.sh
scripts/package.sh
```

Networked scripts only run when explicitly invoked. They never update tracked
files, create commits, submit changes, or publish artifacts.
