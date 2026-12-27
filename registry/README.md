# Local Nova 14 registry drafts

Build the local registry:

```sh
scripts/build-registry.sh
```

Then open Nova Settings → Tools → Registries → Add → From a Local File and
select `registry/registry.json`. Set the registry refresh interval to Never
during acceptance testing.

## Status

Checked against upstream on 2026-12-27.

- Expert **v0.2.7** (2026-12-24) uses official `darwin_arm64` and `darwin_amd64`
  release assets from **`expert-lsp/expert`** (not the old `elixir-lang/expert`
  path). This is the current latest; `nightly` exists but is a pre-release.
  It still dies when started from `/`, as does the 2026-12-27 nightly, so the
  definition starts it from the temp folder; see "The empty-workdir trap".
- ELP **2026-12-14** uses official Apple Silicon and Intel macOS archives built
  against **OTP 27.3** — deliberately the *lowest* OTP build in the release, not
  the newest. Upstream ships otp-27.3, otp-28.5, and otp-29.1 builds of each
  architecture, and the `otp-XX` tag is a floor rather than an exact match: the
  binary is self-contained Rust (`otool -L` shows only CoreFoundation,
  CoreServices, libiconv, libSystem — nothing from Erlang), and the OTP coupling
  lives in the embedded erlang-service beams, which load on newer runtimes but
  not older ones. Pinning 27.3 therefore covers OTP 27, 28, and 29 with one
  asset per architecture. Verified before pinning: both archives contain a
  single `elp` at their root, the binary reports
  `elp 1.1.0+build-2026-12-14`, and the 27.3 build runs under an OTP 29
  runtime — it reports `L1262 variable 'Unbound' is unbound` on a
  deliberately broken module, which is an `erl_lint` code and so proves the
  beam-based service actually started rather than failing silently.
  **OTP 26 is out of scope**: the 2026-08-07 release dropped the otp-26.2 asset
  that 2026-06-10 carried, so serving OTP 26 would mean pinning a stale ELP.
  The backward-failure direction (27.3 build on an OTP 26 runtime) is inferred
  from the BEAM version rule, not measured — only OTP 29 is installed here.
- gopls **v0.25.0** (2026-12-11) is listed as an experimental `pkg:golang`
  capability probe. Every gopls release from v0.17.1 through v0.25.0 attaches
  zero binary assets (checked via the releases API), and Nova 14.1 rejects
  `pkg:golang`, so manual installation remains required on that Nova version.
  See the gopls section below.

## Expert and ELP install from Nova

Both are `pkg:github` asset packages. Install them under Settings → Tools, then
enable them under Settings → Languages. No install script and no launchd change.

Installing is not the same as launching, and the two fail differently:

- **Nova reports what it resolved** in Settings → Languages → *(language)* →
  *(server)*, under **Location**. `not found` there means the command is not
  resolvable on the PATH Nova searches, whatever the Tools UI says about the
  package. A **dangling symlink** earlier on that PATH causes it, and hides
  from `command -v`, which reports "not found" for a broken link rather than
  naming it. Use `ls -l` on every hit for the name.
- **A resolved server can still die on start.** Nova launches servers with an
  empty working directory, so cwd is `/` — read-only on macOS. A server that
  writes relative to cwd fails outright; see "The empty-workdir trap" below.

A correct managed install looks like this:

```
Tools/packages/<id>/nova-receipt.json
Tools/bin/<id> -> Tools/packages/<id>/<binary>     (symlink)
```

If `Tools/bin/<id>` is a **regular file** rather than a symlink, something
copied a binary over Nova's install and is shadowing it.

Until the log shows `Engine initialized for project <name>`, Expert ignores
hover/completion with `before engine … Ignoring` — that is expected, not a
syntax-extension bug.

## The empty-workdir trap

Nova starts a language server with **no working directory**, so the process
inherits cwd `/`, the sealed read-only system volume. Nova's own console shows
it plainly:

```
Starting language server; binary: "expert", args: ["--stdio"], workdir: ""
Kernel pid terminated (application_controller)
  {badmatch,{error,erofs}}  lib/expert/application.ex:91
```

`erofs` is errno for read-only file system. Expert dies during
`Application.start`, before answering anything — which looks identical to "the
server was never launched", because it leaves no log (it cannot write one) and
no process to find in `ps`.

This is **not** uniform across servers. Verified by running each from `/`:

| Server | Survives cwd `/` |
|---|---|
| ELP | yes — never writes relative to cwd |
| Expert | **no** — dies with `erofs` |

The language-server schema has no working-directory key. The full set Nova's
own registry uses is `id`, `name`, `languages`, `package`, `command`,
`root_markers`, `extensions_replaceable`. An affected server has to change
directory in its `command` instead, as Expert's definition does:

```toml
command = ["/bin/sh", "-c", 'cd "${TMPDIR:-/tmp}" && exec expert --stdio']
```

Confirmed in Nova 14.1 with the managed Expert 0.2.7 and no other `expert` on
PATH: it runs from the temp folder, reaches `Engine initialized`, and hover
works. `Location` may show `/bin/sh` rather than Expert, in which case a missing
Expert shows up only in the Extension Console. Expert's startup log goes to
`$TMPDIR/.expert/expert.log`.

Nova can keep an older `command` in its own settings, and that wins over the
registry. If the Extension Console still shows `binary: "expert"`, the saved
command is the reason. Go back to
`["expert", "--stdio"]` once Expert survives a read-only working directory.

When a server starts and then vanishes, read the Extension Console before
changing any setting. It is the only place the exit reason appears, and it is
what turned this from a week of guessing into one line.

## Blood: no package, uses the installed compiler

`blood lsp` is part of the compiler binary, so `Definitions/LanguageServers/
blood.toml` names no package and Nova resolves `blood` from its login-shell PATH.
Users install Blood in any normal way (for example `mise use -g blood`), fully
quit and reopen Nova, and enable it under Settings → Languages → Blood.

The server looks for `package.blood` or `workspace.blood` only in the project
root it is given. In Nova that is the open project, so open the Blood package
itself (for example `fixtures/blood`, not this repository). Otherwise the server
runs but answers nothing and logs `manifest missing: package.blood`.

Checked with Blood 0.0.23 by speaking LSP to the binary from `/`: it starts, so
the empty-workdir trap does not apply, and it answers hover, document symbols,
folding, and diagnostics. It also advertises definition and workspace symbols.
Completion and formatting return `method not found`.

## gopls: pkg:golang capability probe with manual fallback

The registry deliberately exposes gopls as a `pkg:golang` package so the Tools
UI models the managed-install flow we want and can probe future Nova support.
Nova 14.1 cannot complete that install for two independent reasons:

- The `golang/tools` releases from `gopls/v0.20.0` through `gopls/v0.25.0`
  attach **zero assets** (checked via the GitHub releases API), so there is no
  binary for `pkg:github` or `pkg:generic` to fetch.
- Nova 14.1 refuses the source type that would build it: installing a
  `pkg:golang` package fails with
  `This version does not support the package type "golang"`.

`Definitions/Packages/gopls.toml` therefore remains a **capability probe**, not
a claim that Nova 14.1 can install gopls. When Nova reports `This version does
not support the package type "golang"`, install gopls manually. The associated
language-server command is still `gopls`, so Nova resolves that manual install
from its login-shell PATH.

Users install gopls once, by any normal route:

```sh
mise use -g go:golang.org/x/tools/gopls@latest   # or
brew install gopls                                # or
go install golang.org/x/tools/gopls@latest
```

After installation, fully quit and reopen Nova, enable gopls under Settings →
Languages → Go, and confirm **Location** points to the installed executable.
No launchd change, Custom Language Server, or install script is needed. gopls
is also unaffected by the
empty-workdir trap in the sense that matters here — it keeps its caches in
`GOCACHE`/`TMPDIR` rather than cwd — but confirm rather than assume it, the
same way ELP and Expert were checked.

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

**This says nothing about how Nova finds the server itself.** The listing above
is read off a server that is *already running*, so it describes the environment
Nova hands a child — not the search path Nova uses to locate the executable
before spawning it. Those are different questions, and conflating them is what
made a broken setup look correct for an entire debugging session. Whether a
managed install in `Tools/bin` is resolvable on its own, with nothing of that
name on the login-shell `PATH`, is **not yet established** — the `Location`
field is the only honest way to check on a given machine.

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
