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
ExUnit's `test/foo_test.exs:12` failure locations. One known limitation: an
Elixir diagnostic carries its severity on the header line and its location
several lines later, and Nova matches a line at a time, so compiler **warnings
are reported as errors** in the Issues pane.

## Finding your tools

Nova is a GUI application, so processes it spawns inherit
`/usr/bin:/bin:/usr/sbin:/sbin` — where mise, asdf, and Homebrew installs of
`mix` are all invisible. Every tool this extension runs is therefore launched
with an extended `PATH` covering `~/.local/bin`, the mise and asdf shims,
`/opt/homebrew/bin`, `/usr/local/bin`, `~/.mix/escripts`, and Nova's own
`Tools/bin`.

If `mix` still is not found, either put it on one of those paths or run
`scripts/install-expert-for-nova.sh` from the source repository, which also
extends the launchd `PATH` that GUI apps inherit.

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

The extension does **not** download or manage Expert. Use the local registry
draft and/or:

```sh
scripts/install-expert-for-nova.sh
```

Then fully quit Nova (Cmd-Q) and reopen a Mix project (`mix.exs` as root).

### Expert troubleshooting (hard-won)

| Symptom | Cause | Fix |
|---|---|---|
| Hover / cross-file completion empty; log says `before engine … Ignoring` | Project engine not finished (or stuck) | Wait for `Engine initialized for project …` in `.expert/expert.log`. If stuck: quit Nova, `pkill -f build_engine.exs`, `EXPERT_CLEAN_ENGINE=1 scripts/install-expert-for-nova.sh`, reopen |
| Language settings show Expert on, but no log activity | Nova GUI PATH is often only `/usr/bin:/bin` — cannot find `expert` (registry empty, mise/Homebrew invisible) | Run the install script (links Expert into `~/.local/bin`, mise shims, Homebrew, Nova Tools) **or** Custom Language Server with the absolute path (`mise which expert` / `~/.local/bin/expert`), args `--stdio` |
| Watching `project/.expert/expert.log` stays old | Expert may log under the workspace cwd (e.g. monorepo parent) | Also check `~/Developer/nova/.expert/expert.log` if that is where Nova’s process cwd is |
| Engine never builds | System `erl` wrapper broken when symlinked (common with mise) | Install script writes a direct `erlexec` wrapper; ensure `elixir`/`erl` work in a clean shell |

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
