# Elixir and Go tasks, commands, and clips design

Status: draft for review

## Context

The Elixir and Go extensions already provide Tree-sitter language support,
offline completions, and format on save (`mix format` and toolchain `gofmt`).
Language-server features remain with Expert and gopls via the local registry.

What is still missing in daily Nova use is project workflow: running compile,
test, and server commands from the Tasks UI; cursor-aware “run this test”
actions; and a small set of multi-line boilerplate clips. Those belong in the
language extensions without reimplementing the language servers.

Format on save is already shipped and is not redesigned here. Erlang stays out
of this design so it can remain runtime-free.

## User experience

### Tasks

When a workspace is a Mix or Go module project, a task assistant contributes
named tasks to Nova’s task picker with no Project Settings setup.

Elixir (Mix project):

- A composite **Mix** task for Build / optional Run.
- Discrete tasks for test, deps, format check, and Ecto when relevant.
- **IEx** attached to the project via `iex -S mix` (always, persistent).
- **IEx + Phoenix** via `iex -S mix phx.server` when Phoenix is detected
  (persistent; preferred over bare `mix phx.server` when a shell is wanted).
- **Observer** starts the OTP Observer GUI against the Mix project
  (persistent until stopped).
- Bare **Phoenix Server** (`mix phx.server`) remains available when Phoenix is
  detected for runs that do not need a shell.

Go (module with `go.mod`):

- A composite **Go** task for Build / Run.
- Discrete tasks for test, vet, and mod tidy.

Task output uses issue matchers so compiler and test failures become clickable
Issues. Persistent tasks (IEx, Phoenix server, Observer) use Nova’s
persistent-run affordance.

**Interactivity note:** Nova task reports are not a full terminal. IEx is still
worth shipping as an attached project shell many users launch from the IDE;
line editing and multiline paste may be limited compared to Terminal.app. That
does not make IEx a debugger substitute—breakpoints and DAP stay out of scope.
Observer opens its own wx window and only needs the BEAM node kept alive.
If the workspace is not a Mix or Go project, the assistant contributes nothing.

### Commands

Editor and command-palette actions cover work that needs the current file or
cursor:

| Elixir | Go |
|---|---|
| Test at Cursor | Test at Cursor |
| Test File | Test Package |
| Test Project | Test Module |
| Open mix.exs | Open go.mod |
| Open .formatter.exs | |

Test commands require a saved local path. Failures leave a concise notification
and details in the Extension Console. Commands do not depend on Expert or
gopls.

### Clips

Each extension ships a small `Clips.json` of multi-line skeletons with tab
stops. Clips target patterns that completions handle poorly: GenServer and
LiveView shapes for Elixir, `if err != nil` and table-driven tests for Go.
They do not replace one-token completions.

## Architecture

### Surfaces

| Surface | Mechanism | Role |
|---|---|---|
| Task assistant | `nova.assistants.registerTaskAssistant` | Auto-detected Build / Run / Test tooling |
| Commands | `commands` in `extension.json` + `nova.commands.register` | Cursor- and file-aware actions |
| Clips | bundle-root `Clips.json` | Static snippet skeletons (no process) |
| Issue matchers | `issueMatchers` in `extension.json` | Parse tool output into Issues |

Static task templates are not used in v1. Assistants already know the project
shape; templates can be added later if users need long-lived custom arg forms.

### Runtime layout

Extend the existing Scripts runtime; do not add a second process model.

```
Scripts/
  main.js              # activate/deactivate: format-on-save + tasks + commands
  format-on-save.js    # existing
  core.js              # pure helpers, root resolution, detection helpers
  tasks.js             # Task assistant provideTasks / resolveTaskAction
  commands.js          # command handlers
  runner.js            # shared Process argv runner (optional extract)
Clips.json
```

Manifest updates (when implemented):

- Register editor / extensions / command-palette commands with syntax filters.
- Register `issueMatchers`.
- Categories gain `tasks`, `commands`, and `clips` alongside `languages` and
  `completions`.
- Entitlements stay `process: true` and `filesystem: "readonly"`. No network
  and no filesystem write.

### Process rules

All tool invocations:

- Use `/usr/bin/env` with a discrete argument array (no shell, no path
  interpolation into a command string).
- Set `cwd` to the resolved project or module root.
- Rely on tools already on `PATH` (`mix`, `iex`, `elixir`, `go`). Do not
  bundle or download them.
- Do not create a `LanguageClient` or manage Expert/gopls.

Shared helpers should reuse the format-on-save project-root walk patterns.

## Project-root and capability detection

### Elixir

Starting from the active document directory (or workspace root when no path),
walk upward within the workspace:

1. Nearest directory containing `mix.exs` is the Mix project root (cwd).
2. Prefer a nearer `.formatter.exs` only for “Open .formatter.exs”, not as the
   Mix cwd when `mix.exs` sits higher (umbrella apps: cwd is the app or
   umbrella root that owns the relevant `mix.exs` for the file — use nearest
   `mix.exs` to the document).

Capability flags (cheap, local only):

- **Phoenix**: `mix.exs` text contains a Phoenix dependency (`:phoenix`) or
  `deps/phoenix` exists under the project root.
- **Ecto**: `mix.exs` contains `:ecto` or `:ecto_sql`, or `deps/ecto` /
  `deps/ecto_sql` exists.

Do not parse Hex or hit the network. False negatives are acceptable; users can
still run Mix from a terminal.

### Go

Nearest `go.mod` within the workspace is the module root and process cwd.
Package-scoped commands (`go test .`) use the directory of the current `.go`
file when it is inside the module.

## Task catalog

### Elixir

#### Composite: Mix

| Action | Command | When |
|---|---|---|
| Build | `mix compile` | Always in a Mix project |
| Run | `iex -S mix phx.server` | Phoenix detected; persistent (IEx attached) |
| Clean | *(none)* | Avoid destructive `deps.clean` defaults |

Non-Phoenix Mix projects expose Build only on this composite task. Day-to-day
IEx, test, and deps work use the discrete tasks below. Composite Run prefers
**IEx-attached** Phoenix so the default Run button matches common local
development (`iex -S mix phx.server`).

#### Discrete tasks (Run action only)

| Task | Argv | When | Persistent |
|---|---|---|---|
| IEx | `iex -S mix` | Mix project | yes |
| IEx + Phoenix | `iex -S mix phx.server` | Phoenix detected | yes |
| Phoenix Server | `mix phx.server` | Phoenix detected | yes |
| Observer | see below | Mix project | yes |
| Mix Test | `mix test` | Mix project | no |
| Mix Deps Get | `mix deps.get` | Mix project | no |
| Mix Format Check | `mix format --check-formatted` | Mix project | no |
| Ecto Create | `mix ecto.create` | Ecto detected | no |
| Ecto Migrate | `mix ecto.migrate` | Ecto detected | no |
| Ecto Rollback | `mix ecto.rollback` | Ecto detected | no |

`Mix Format Check` is a CI-style verification task. It does not replace format
on save.

#### IEx attachment

Always use the standard Mix attach forms so the project, deps, and config load
exactly as in a normal terminal:

```text
iex -S mix
iex -S mix phx.server
```

Resolved as `/usr/bin/env` with args `["iex", "-S", "mix"]` or
`["iex", "-S", "mix", "phx.server"]`, cwd = Mix project root. Do not wrap in a
login shell. Do not pass extra `-e` snippets for the main IEx tasks—the point
is an attached interactive shell on the project.

#### Observer

Launch the OTP Observer GUI with the Mix project loaded and keep the VM alive
until the user stops the task:

```text
elixir -S mix run --no-halt -e ":observer.start()"
```

Resolved as `/usr/bin/env` with args:

```text
["elixir", "-S", "mix", "run", "--no-halt", "-e", ":observer.start()"]
```

cwd = Mix project root. Observer requires a local Erlang/OTP build with wx
(standard on macOS/Homebrew and most asdf/mise OTP builds). If Observer fails
to start (missing wx), the task fails with console detail and a concise
notification—do not bundle wx or ship an alternate UI.

Optional follow-up (not v1): named node / cookie flags for attaching Observer
to a remote or already-running release node. v1 only observes the project node
started by this task.

### Go

#### Composite: Go

| Action | Command | When |
|---|---|---|
| Build | `go build ./...` | Module present |
| Run | `go run .` | Module present (module root cwd) |
| Clean | *(none)* | |

#### Discrete tasks (Run action only)

| Task | Argv | When |
|---|---|---|
| Go Test | `go test ./...` | Module present |
| Go Vet | `go vet ./...` | Module present |
| Go Mod Tidy | `go mod tidy` | Module present |

## Command catalog

### Elixir commands

| Title | Handler behavior |
|---|---|
| Test at Cursor | Resolve Mix root and document path. Run `mix test` with argument `relative/or/absolute/path.exs:line` using the primary cursor’s line (1-based). Prefer paths Mix accepts from the project cwd (relative to Mix root when possible). |
| Test File | `mix test <file>` for the current path when it looks like a test (`*_test.exs` or under `test/`). Otherwise still pass the path and let Mix report. |
| Test Project | `mix test` at Mix root. |
| Start IEx | Same argv as the **IEx** task (`iex -S mix`); prefer invoking via the task runner / process helper so behavior matches the Tasks UI. |
| Start IEx + Phoenix | Same as **IEx + Phoenix** task when Phoenix is detected; otherwise notify that Phoenix was not detected. |
| Start Observer | Same as the **Observer** task. |
| Open mix.exs | Open nearest `mix.exs` via `nova.workspace.openFile`. |
| Open .formatter.exs | Open nearest `.formatter.exs` if present; warn if missing. |

Filters: editor-focused, `documentHasPath` for test-at-cursor and test-file,
syntaxes `elixir` / `heex` / `eex` where appropriate. IEx, Observer, and
open-config commands may live under the Extensions menu without a strict
syntax filter so they work from any file in a Mix project.

### Go commands

| Title | Handler behavior |
|---|---|
| Test at Cursor | In a `.go` file, scan upward from the cursor for `func TestName` or `func BenchmarkName`. Run `go test -run ^Name$` with cwd = package directory. If no test function is found, notify and do nothing. |
| Test Package | `go test .` with cwd = directory of the current file. |
| Test Module | `go test ./...` with cwd = module root. |
| Open go.mod | Open nearest `go.mod`. |

Filters: syntax `go` for test commands; `documentHasPath` where needed.

### Implementation note for command output

Nova task actions attach naturally to the Tasks report UI and issue matchers.
Command handlers should share the same argv builder as tasks. Prefer running
tests through a `TaskProcessAction`/`Process` path that still applies the same
issue matchers when the API allows; otherwise stream stdout/stderr to the
Extension Console and surface a single failure notification. The design does
not require a custom sidebar.

## Issue matchers

Define matchers in each extension manifest and attach them to compile/test
tasks (and to test commands when possible).

### Elixir / Mix (illustrative; tune against real output)

- Compile / syntax errors that include file and line (Mix `** (CompileError)`
  and related forms).
- ExUnit failure locations of the form `test/path/file_test.exs:LINE`.

### Go

- Compiler and vet diagnostics: `file.go:line:col: message`.
- Test failures that include file:line references.

Matchers are validated later with fixture transcripts checked into
`fixtures/` or `scripts/fixtures/`. Exact regexes are an implementation detail
but must be covered by automated tests before release.

## Clips catalog

Clips are static. Keep the set small and multi-line. Use Nova snippet
placeholders (`$0`, `${1:name}`) and optional `trigger` + `syntax` +
`scope: "editor"`.

### Elixir extension `Clips.json`

Groups (suggested folder names):

**OTP / GenServer**

- GenServer module skeleton with `start_link`, `init`, `handle_call`,
  `handle_cast`, `handle_info` tab stops.
- Child spec map snippet.

**LiveView / Phoenix**

- LiveView module (`use MyAppWeb, :live_view`, `mount`, `render` or HEEx).
- `handle_event/3` stub.
- `handle_info/2` stub.
- `mount/3` stub.
- Function component (`attr`, `slot`, `~H"""…"""`).

**Templates**

- `~H"""…"""` block (syntax `elixir` and/or `heex` as appropriate).

**ExUnit**

- `describe` / `test` block pair.
- `setup` block.

Avoid shipping bare `def` / `defmodule` if existing completions already cover
them well; clips should earn their slot with structure.

### Go extension `Clips.json`

**Errors**

- `if err != nil { return err }`.
- `if err != nil { return ${1:nil}, err }`.
- `if err != nil { return fmt.Errorf("…: %w", err) }` (optional third).

**Tests**

- `func Test${1:Name}(t *testing.T) { … }`.
- Table-driven test loop.
- `func Benchmark${1:Name}(b *testing.B) { … }`.

**Common shapes**

- Context with cancel.
- Struct type + constructor `New…`.

## Preferences

v1 adds **no** new preferences. Format-on-save prefs stay as they are.

Follow-up candidates (not in v1):

- Extra args for `mix test` / `go test`.
- Custom Run command override for Mix/Go composites.

## Activation

Keep language activation events. Optionally add:

- Elixir: `onWorkspaceContains:mix.exs`
- Go: `onWorkspaceContains:go.mod`

so task assistants register even before a language file is focused. Document
both approaches; implementation may use either as long as tasks appear for
typical project opens.

## Validation

### Automated (implementation phase)

- Manifest: commands present, categories include tasks/commands/clips,
  entitlements remain process + readonly filesystem, no network.
- Detection helpers: Mix root, Phoenix/Ecto flags, Go module root (unit tests
  in Node, same style as format-on-save core tests).
- Argv builders: test-at-cursor paths with spaces and punctuation stay discrete
  argv elements.
- Issue matcher regexes against fixture tool output.
- `Clips.json` parses; each clip has `name` and `content`.
- Existing parser, fixture, registry, package, and validate suites still pass.

### Nova 14 acceptance

- In a plain Mix app: Mix Build/Test/Deps/Format Check, **IEx**, and
  **Observer** appear; no Phoenix/Ecto tasks.
- **IEx** runs `iex -S mix` at the Mix root and stays persistent until stopped.
- **Observer** opens the Observer window and keeps the node alive until
  stopped; missing wx fails clearly.
- In a Phoenix + Ecto app: **IEx + Phoenix**, bare Phoenix Server, and Ecto
  tasks appear; composite Mix Run uses IEx-attached `phx.server`.
- In a Go module: Go Build/Run/Test/Vet/Tidy behave; Run uses module root.
- Non-Mix / non-Go folders: no spurious tasks.
- Test at Cursor for ExUnit line and Go `TestFoo` name.
- Issue matcher click-through from a deliberate compile or test failure.
- Clips insert with working tab stops under the correct syntax.
- Format on save still works; Expert/gopls still independent when enabled or
  disabled.

## Out of scope

- Changing format-on-save defaults or adding Format Document commands (format
  path is already covered).
- Erlang tasks, commands, or clips.
- Debug adapters, DAP, or `IEx.pry` / breakpoint workflows (IEx here is an
  attached project shell, not a Nova debugger backend).
- Remote Observer attach (named nodes, cookies, releases) in v1.
- Phoenix generators (`phx.gen.*`) and other multi-step wizards.
- Bundling or installing Elixir, Mix, Erlang/wx, Go, or language servers.
- Sidebars, themes, color assistants, key-binding packs.
- Replacing Expert or gopls diagnostics with extension issue assistants.

## Implementation order (after approval)

1. Shared detection + argv helpers and tests.
2. Task assistant + issue matchers for Elixir, then Go.
3. Editor commands (test at cursor first).
4. `Clips.json` for both extensions.
5. Manifest categories, README, CHANGELOG, LOCAL_ACCEPTANCE.
6. Validator updates for commands/clips/task assistant presence.

## Defaults summary

| Topic | Choice |
|---|---|
| Task discovery | Assistants (not templates) |
| Non-Phoenix Mix Run | Omitted on composite; use **IEx** task |
| Phoenix Mix Run | `iex -S mix phx.server` (IEx attached) |
| IEx | `iex -S mix` always; + Phoenix variant when detected |
| Observer | `elixir -S mix run --no-halt -e ":observer.start()"` |
| Full-suite test | Task **and** Test Project/Module command |
| Focused test | Commands only |
| Clips size | Small, multi-line only |
| New prefs | None in v1 |
| Erlang | Out |
| Format | Unchanged |
