# Local Nova 14 registry drafts

Build the local registry:

```sh
scripts/build-registry.sh
```

Then open Nova Settings → Tools → Registries → Add → From a Local File and
select `registry/registry.json`. Set the registry refresh interval to Never
during acceptance testing.

## Status

- Expert v0.1.8 uses official `darwin_arm64` and `darwin_amd64` release assets
  from **`expert-lsp/expert`** (not the old `elixir-lang/expert` path).
- gopls v0.23.0 intentionally uses a `pkg:golang` candidate definition. Nova's
  public registry currently contains no Go package example. This entry is a
  local capability probe, not a publication-ready claim.
- ELP 2026-06-10 uses official Apple Silicon and Intel macOS archives built
  against OTP 27.3. Use Homebrew or a custom server for another OTP build.

## Expert install for Nova (recommended)

Nova’s GUI process often has a minimal `PATH` (`/usr/bin:/bin` only). Enabling
Expert in Languages without a discoverable binary leaves hover and project-wide
completion dead while Tree-sitter still provides local symbols.

From the monorepo root:

```sh
scripts/install-expert-for-nova.sh
# if a previous engine build hung:
EXPERT_CLEAN_ENGINE=1 scripts/install-expert-for-nova.sh
```

Then **Cmd-Q Nova** and reopen a Mix project. Custom Language Server fallback:

```text
path: ~/.local/bin/expert
args: --stdio
languages: elixir, heex, eex
```

Until the log shows `Engine initialized for project <name>`, Expert ignores
hover/completion with `before engine … Ignoring` — that is expected, not a
syntax-extension bug.

## gopls install for Nova (recommended)

Same GUI `PATH` problem as Expert, with an extra wrinkle: `go install` writes to
`GOBIN`, which mise and asdf often point inside the toolchain directory — so
gopls disappears on the next Go upgrade and Nova never sees it either way.

From the monorepo root:

```sh
scripts/install-gopls-for-nova.sh
# to reinstall over an existing binary:
GOPLS_FORCE_INSTALL=1 scripts/install-gopls-for-nova.sh
```

That redirects a managed-toolchain `GOBIN` to `$GOPATH/bin`, copies gopls into
`~/.local/bin` and Nova's `Tools/bin`, and extends the launchd `PATH`. Then
**Cmd-Q Nova** and reopen a Go module.

If Nova 14 rejects the managed gopls package, install the pinned version by
hand:

```sh
go install golang.org/x/tools/gopls@v0.23.0
```

Then add gopls as a Custom Language Server for the `go` syntax with command
`gopls` and no arguments. Do not redistribute a locally built gopls binary.

ELP can instead be installed with:

```sh
brew install erlang-language-platform
```

Then add ELP as a Custom Language Server for the `erlang` syntax with command
`elp server`.
