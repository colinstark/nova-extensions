# Elixir for Nova

Tree-sitter language support for Elixir, HEEx, and EEx on Nova 14 or newer.

## Included without a language server

- Syntax highlighting and embedded-language highlighting
- Code folding and document symbols
- Comments, indentation, and matching pairs
- Stable language forms, Kernel functions, guards, built-in types, and sigils
- Contextual completions for common standard-library, OTP, Phoenix, Ecto,
  Plug, Mix, ExUnit, and Logger modules
- Completions for symbols indexed from the current workspace
- Optional format on save via the project's `mix format`

## Format on save

Format on save is **enabled by default**. Disable it in Extension Preferences,
or override it per workspace (inherit / enable / disable).

When enabled, saving a local `.ex`, `.exs`, `.heex`, or `.eex` file runs:

```sh
mix format - --stdin-filename /absolute/path/to/file
```

The unsaved buffer is sent on standard input so the previous on-disk contents
are never formatted by mistake. The working directory is the nearest project
root with `.formatter.exs` or `mix.exs` inside the workspace. Only the region
that actually changed is rewritten, so the caret keeps its place and a single
undo does not discard the whole file. Remote and untitled documents are left
unchanged. Failures leave the original buffer intact and report details in the
Extension Console.

`mix format` runs with `MIX_QUIET=1`. Without it, a project with `plugins:` in
`.formatter.exs` — which includes every Phoenix app — prints `==> dep` and
`Compiling …` on standard output ahead of the formatted source, and those lines
would land in your file. Output that still looks like Mix progress is refused
rather than saved.

Formatting is allowed 15 seconds, because `mix format` has to boot the BEAM and
load the project; the first save after `mix deps.get` or `mix clean` is the slow
one.

This path does not require Expert. The extension does not install Elixir or
Mix, but it does look for `mix` beyond Nova's minimal GUI `PATH` — see
[Finding your tools](#finding-your-tools).

## Tasks and commands

When the workspace (or open document) is inside a Mix project (`mix.exs`), the
extension contributes tasks and command-palette actions. These use `mix` /
`iex` / `elixir` (see [Finding your tools](#finding-your-tools)). They do
**not** require Expert.

Each task resolves its Mix project when you run it, not when the task list was
built, so in an umbrella a task always runs against the app you currently have
open rather than whichever one was focused first.

### Tasks (sidebar / task picker)

| Task | What it runs |
|---|---|
| **Mix** → Build | `mix compile` |
| **Mix** → Run | `iex -S mix phx.server` (only when Phoenix is detected) |
| **IEx** | `iex -S mix` |
| **IEx + Phoenix** | `iex -S mix phx.server` (Phoenix projects) |
| **Phoenix Server** | `mix phx.server` (Phoenix projects) |
| **Observer** | `elixir -S mix run --no-halt -e ":observer.start()"` |
| **Mix Test** | `mix test` |
| **Mix Deps Get** | `mix deps.get` |
| **Mix Format Check** | `mix format --check-formatted` |
| **Ecto Create / Migrate / Rollback** | matching `mix ecto.*` (Ecto projects) |

Phoenix and Ecto are detected from `mix.exs` deps or an existing `deps/` tree.

**Mix Format Check** is deliberately the one task without issue matchers.
`mix format --check-formatted` prints offending paths on their own lines —
ANSI-coloured even when not attached to a terminal — and the line numbers only
in the diff underneath, so no single-line pattern can pair a file with a line.
Read its output in the Extension Console.

Compile and test tasks attach issue matchers so failures become clickable
Issues. They match the block form Elixir 1.15 and newer emit — the
`└─ lib/foo.ex:5:14:` location line — plus `** (SomeError) … file:line` and
ExUnit's `test/foo_test.exs:12` (and umbrella `apps/<app>/test/…`) failure
locations. Compiler **warnings keep warning severity**: the matcher reads the
`warning:` / `error:` header above each diagnostic block rather than treating
every location line as an error.

## Finding your tools

Nova is a GUI application, so processes it spawns inherit
`/usr/bin:/bin:/usr/sbin:/sbin` — where mise, asdf, and Homebrew installs of
`mix` are all invisible. Every tool this extension runs is therefore launched
with an extended `PATH` covering `~/.local/bin`, the mise and asdf shims,
`/opt/homebrew/bin`, `/usr/local/bin`, `~/.mix/escripts`, and Nova's own
`Tools/bin`.

If `mix` still is not found, put it on one of those paths.

### Commands (Command Palette / Extensions menu)

Search for **Elixir:** in the command palette:

- **Test at Cursor** / **Test File** / **Test Project**
- **Start Observer**
- **Open mix.exs** / **Open .formatter.exs**

Focused tests need a saved on-disk file, and **Test at Cursor** / **Test File**
need an ExUnit test file (`*_test.exs`) — `mix test` rejects anything else.

There is deliberately no **Start IEx** command. Palette commands run with stdin
closed, so `iex -S mix` would come up as a BEAM node you cannot type into. Use
the **IEx** entry in the **Tasks** sidebar instead. **Start Observer** is a
command because Observer opens its own window and never reads stdin.

## Clips

One clip, `pipe`, inserts a `|>` step with the function name selected:

```elixir
|> fun()
```

Type `pipe` and press Tab, or find it in the Clips sidebar under **Elixir**.

## Semantic language features

Nova 14 can connect this syntax to
[Expert](https://expert-lsp.org/), the official Elixir language server. Expert
provides **project-wide** completion, diagnostics, hover, formatting, and
navigation. Offline completions in this extension only cover the current file
plus a fixed catalog — they are not a substitute for Expert.

The extension does **not** download or manage Expert. Nova does: install the
Expert package under Settings → Tools, then enable it for `elixir`, `heex`, and
`eex` under Settings → Languages. Fully quit Nova (Cmd-Q) and reopen a Mix
project (`mix.exs` as root).

**No binary should be copied anywhere.** Nova itself runs with a bare `PATH`,
but it launches language servers with a login-shell `PATH` plus its own
`Tools/bin`, so Expert reaches `erl`, `elixir`, and `mix` unaided. That PATH
puts user directories **ahead** of `Tools/bin`, so a copy of `expert` in
`~/.local/bin` does not merely duplicate the managed install — it silently
overrides it, including across upgrades.

Nova reports the binary it actually resolved in Settings → Languages → Elixir →
Expert, under **Location**. That field is the fastest diagnostic there is: if it
reads `not found` while the package is installed and showing as active, the
command is not resolvable on the PATH Nova searches, and nothing else you change
will matter. A **dangling symlink earlier on that PATH produces exactly this**,
because a broken link is not executable — and `command -v expert` also reports
"not found" for it, so the shadowing copy stays invisible unless you look for it
with `ls -l`.

### Expert needs a writable working directory

Nova starts language servers with an empty working directory, so the process
inherits cwd `/` — the sealed, **read-only** system volume on macOS. Expert
writes relative to cwd during `Application.start` and dies before serving a
single request:

```
Starting language server; binary: "expert", args: ["--stdio"], workdir: ""
Kernel pid terminated (application_controller)
  {badmatch,{error,erofs}}  lib/expert/application.ex:91
```

`erofs` is errno for read-only file system. This is not configurable away: the
registry schema has no working-directory key — it is only `id`, `name`,
`languages`, `package`, `command`, `root_markers`, and `extensions_replaceable`
— and an extension-launched `LanguageClient` receives `/` as well, which was
verified rather than assumed. Not every server is affected: ELP survives cwd `/`
because it never writes there, so do not carry this workaround over to it.

Until Expert tolerates a read-only working directory, start it through the
launcher shipped in this bundle:

```sh
cp Elixir.novaextension/bin/expert-launcher.sh ~/.local/bin/expert
chmod +x ~/.local/bin/expert
```

Then fully quit and reopen Nova. `~/.local/bin` sits ahead of Nova's
`Tools/bin` on the PATH Nova searches, so this is what `expert` resolves to; the
script `cd`s somewhere writable and execs the Nova-managed binary, whose name it
reads from `nova-receipt.json` so it survives upgrades. Nothing about the
managed install is modified.

Use `cp`, **never** `ln -s` onto an existing `expert`. Copying onto a symlink
writes through it to the target — that is how a Nova-managed Expert binary got
overwritten with a shell script while this bug was being tracked down.

Two consequences worth knowing. `expert.log` moves to
`~/Library/Caches/expert-lsp/.expert/expert.log`, so the project-local path
below goes stale unless the caller sets `EXPERT_CWD` to the project root. And
because a bare `expert` on `PATH` is now the launcher, reproducing the crash
requires invoking the release binary by its absolute path — a `PATH`-resolved
`expert` silently changes directory first and appears to work.

### Expert troubleshooting (hard-won)

| Symptom | Cause | Fix |
|---|---|---|
| Hover / cross-file completion empty; log says `before engine … Ignoring` | Project engine not finished (or stuck) | Wait for `Engine initialized for project …` in `.expert/expert.log`. If stuck: quit Nova, `pkill -f build_engine.exs`, reopen |
| Language settings show Expert on, but no log activity | Expert is enabled but not installed | Install the Expert package under Settings → Tools. Confirm `Tools/bin/expert` is a **symlink** into `Tools/packages/expert/` — a plain file there is a stray copy shadowing the managed install |
| Expert works, then breaks after an upgrade | A copy of `expert` earlier on `PATH` than `Tools/bin` | `command -v expert`. Anything outside `Tools/bin` wins over the managed install and pins you to that old binary; delete it |
| Watching `project/.expert/expert.log` stays old | Expert may log under the workspace cwd (e.g. monorepo parent) | Also check `~/Developer/nova/.expert/expert.log` if that is where Nova’s process cwd is |
| Engine never builds; log shows `Build script exited with status: 126` | An `erl` earlier on `PATH` is a wrapper pinned to a version-manager path that no longer exists | `command -v erl` then read the file. A wrapper hardcoding `ROOTDIR=.../erlang/<version>` breaks the moment that version is upgraded away; delete it so the version manager's own `erl` resolves |
| Console shows `workdir: ""` then `{badmatch,{error,erofs}}` | Nova starts servers with cwd `/`, which is read-only | Expert must be launched from a writable directory — see "Expert needs a writable working directory" above |
| Settings → Languages shows `Location: not found`, package installed | Command not resolvable on Nova's PATH, often a **dangling** symlink shadowing it | `ls -l` every hit for the name across `~/.local/bin`, `/opt/homebrew/bin`, and mise/asdf shims. `command -v` hides broken links by reporting "not found" |

Confirm Expert is alive:

```sh
tail -f .expert/expert.log
# expect: Preparing engine → Engine available → Engine initialized for project <name>
```

## Supported files

- Elixir: `.ex`, `.exs`
- HEEx: `.heex`
- EEx: `.eex`

See `THIRD_PARTY_NOTICES.md` for parser versions and licenses.
