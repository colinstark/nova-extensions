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
root with `.formatter.exs` or `mix.exs` inside the workspace. Remote and
untitled documents are left unchanged. Failures leave the original buffer
intact and report details in the Extension Console.

This path does not require Expert. The extension does not install Elixir or
Mix; `mix` must already be on your `PATH`.

## Tasks and commands

When the workspace (or open document) is inside a Mix project (`mix.exs`), the
extension contributes tasks and command-palette actions. These use `mix` /
`iex` / `elixir` on your `PATH` (GUI PATH is expanded for common mise /
Homebrew locations). They do **not** require Expert.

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
Compile and test tasks attach issue matchers so failures can become clickable
Issues.

### Commands (Command Palette / Extensions menu)

Search for **Elixir:** in the command palette:

- **Test at Cursor** / **Test File** / **Test Project**
- **Start IEx** / **Start IEx + Phoenix** / **Start Observer**
- **Open mix.exs** / **Open .formatter.exs**

Focused tests need a saved on-disk file. Interactive shells (IEx, Observer)
are nicer from the **Tasks** UI (stoppable report); palette commands stream to
the Extension Console.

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
