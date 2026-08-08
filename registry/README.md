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

## gopls: no package, resolved from PATH

gopls is the one server here that Nova cannot install. Two independent reasons,
both verified rather than assumed:

- The `golang/tools` releases from `gopls/v0.20.0` through `gopls/v0.23.0`
  attach **zero assets** (checked via the GitHub releases API), so there is no
  binary for `pkg:github` or `pkg:generic` to fetch.
- Nova 14.1 refuses the source type that would build it: installing a
  `pkg:golang` package fails with
  `This version does not support the package type "golang"`.

So `Definitions/LanguageServers/gopls.toml` declares **no `package`**, and
there is no `Definitions/Packages/gopls.toml`. Nova then resolves `gopls` from
`PATH`. This is Panic's own pattern — `sourcekit-lsp` in the official registry
likewise omits `package`, because it ships with the user's toolchain rather
than being installable.

Users install gopls once, by any normal route:

```sh
mise use -g go:golang.org/x/tools/gopls@latest   # or
brew install gopls                                # or
go install golang.org/x/tools/gopls@latest
```

Nothing else is needed. No wrapper, no launchd change, no absolute Custom
Language Server path.

### Nova gives language servers a login-shell PATH

This is the fact that makes install scripts unnecessary, and it is easy to get
backwards because Nova itself runs with a bare `PATH`. A server it launches
does not:

```
Nova        PATH=/usr/bin:/bin:/usr/sbin:/sbin
elp server  PATH=~/.local/bin:…/mise/installs/erlang/latest/bin:…
                 …:~/Library/Application Support/Nova/Tools/bin
```

A child cannot hold a richer `PATH` than its parent unless the parent sets it,
so Nova is building this deliberately. gopls reaches `go`, and ELP reaches
`erl`/`escript`, without any help.

Note the ordering: the login-shell `PATH` comes **first** and Nova's own
`Tools/bin` comes **last**. Anything a user has installed therefore shadows a
Nova-managed copy of the same name. Copying binaries into `~/.local/bin` does
not merely duplicate a managed install — it silently overrides it.

## ELP install for Nova

ELP needs no install script and no PATH work. Install the package from this
registry under Settings → Tools and enable it under Settings → Languages.

Nova launches a managed language server with a login-shell `PATH` plus its own
`Tools/bin`, not with the bare `PATH` Nova itself runs under. ELP shells out to
`erl` and `escript` to resolve the OTP root, and reaches them through that
PATH. Verify on a running server rather than assuming:

```sh
ps -Ewww -p $(pgrep -f 'elp server' | head -1) | tr ' ' '\n' | grep ^PATH=
```

ELP can instead be installed with:

```sh
brew install erlang-language-platform
```

Then add ELP as a Custom Language Server for the `erlang` syntax with command
`elp server`.

### Diagnostics without hover is the expected failure shape

ELP's syntax diagnostics need neither a loaded project nor a parseable module,
so a file lights up with errors while every hover returns nothing. Hover is the
signal that ELP actually loaded a project; diagnostics are not. Hover only
answers for a parseable module inside an app's source directory — a module with
a single bad form, or a loose `.erl` outside the scanned source dirs, stays
silent by design.

### Diagnostics carrying unrelated warnings

ELP attaches the module's whole compiler-warning set to every diagnostic as
`relatedInformation`, identical on each one. A file with 86 diagnostics
produces 86 copies of the same 16-entry list, so hovering any single error
shows a long column of `Show` rows for warnings on other lines. Nova is
rendering the payload correctly; this is upstream behaviour.
