# Changelog

## Unreleased

- Keep fallback completions deliberately small: stable Kernel functions,
  guards, types, declarations, and indexed local symbols. Remove versioned
  standard-library and framework API catalogs.
- Probe `erl`, `elixir`, and `mix` before reporting Expert ready.
- Fix ExUnit symbol-query compilation. Keep the Pipe clip but omit the `clips`
  library category because Nova 14.1's native validator rejects even its own
  bundled Clips template as having no clip components.

- Remove `scripts/install-expert-for-nova.sh` and rely on Nova's managed
  install. Expert is a `pkg:github` asset package: Settings → Tools installs
  it and Settings → Languages enables it. Nova launches language servers with a
  login-shell PATH plus its own `Tools/bin`, so Expert reaches `erl`, `elixir`,
  and `mix` unaided.
- Remove the Expert launcher workaround. A copied wrapper in `~/.local/bin`
  shadows Nova's managed install and defeats Tools upgrades. This project's
  registry entry starts Expert from the temp folder instead, because Expert
  crashes in the read-only `/` that Nova starts servers in.
- Stop the activation warning and the format-on-save failure notice telling
  users to run that script. They now point at Nova's Tools UI and at installing
  Elixir normally.
- Warn when the Expert on `PATH` lives outside Nova's `Tools/bin`. That PATH
  puts user directories first, so such a copy silently overrides the managed
  install and pins Expert to an old binary across upgrades.

- Match ExUnit failures under `apps/<app>/…` and `deps/…` in the Mix Test
  issue matcher. The previous pattern required a bare `test/` or `lib/`
  prefix, so umbrella-root test runs produced no Issues.
- Terminate in-flight `mix format` processes on dispose and when a tab closes,
  so deactivate cannot leave a BEAM formatter rewriting a torn-down editor.
- Refuse a second concurrent **Start Observer** palette launch.
- Watch `**/mix.exs` so Phoenix/Ecto tasks appear after deps change without a
  workspace restart.
- Pass `MIX_ENV`, `MIX_TARGET`, and related Erlang flags through to spawned
  tools when Nova's environment carries them.
- Treat only mode-executable files as Expert during readiness checks; skip
  non-expert mise install trees on activation.
- Document that compile warnings keep warning severity (they no longer read as
  errors).
- Fold and symbol queries for EEx; ExUnit `test` / `describe` names in the
  Elixir symbol list.

## 0.2.0

- Report `mix compile` warnings as warnings. The compile matcher keyed off the
  `└─ file:line:col` location line and hardcoded a severity of `error`, so every
  ordinary warning filled the Issues pane in red. It now reads severity from the
  `warning:` / `error:` header above the block.
- Stop reporting a working Expert as missing. The readiness check kept its own
  search `PATH` that had drifted from the one every Mix invocation uses, and had
  lost `~/.mix/escripts` — exactly where `mix escript.install` puts Expert. Both
  now derive from a single list. A stale `which` hit pointing at a file that no
  longer exists is also no longer accepted.
- Only suppress the "Expert not found" warning once it has actually been shown.
  The flag was written before the notification was delivered, so a failed
  delivery silenced the warning permanently.
- Run `mix format` in a directory that is both the formatter root and a Mix
  project. Preferring the nearest `.formatter.exs` outright picked a bare
  monorepo root over the real project beneath it, where `mix format` then died
  on `import_deps`.
- Warn when **Test at Cursor** / **Test File** are used outside an ExUnit test
  file instead of surfacing `mix test`'s bare non-zero exit.
- Remove the **Start IEx** and **Start IEx + Phoenix** commands. Palette
  commands run with stdin closed, so they could only ever produce a BEAM node
  nobody can type into. IEx remains in the Tasks sidebar; **Start Observer**
  stays, since Observer opens its own window and never reads stdin.
- Do not build before running the composite Mix task: `iex -S mix phx.server`
  compiles on boot, so `buildBeforeRunning` only paid for the same work twice.

- Fix format on save spawning `mix` without an explicit `PATH`. Nova's GUI
  environment is `/usr/bin:/bin:/usr/sbin:/sbin`, so mise, asdf and Homebrew
  installs were invisible and saving reported "mix was not found" even though
  the Tasks sidebar worked. Tasks, commands, and format on save now share one
  environment (`Scripts/env.js`), which also carries `HOME` and the Mix/Hex
  variables through so Mix keeps finding `~/.mix` and `~/.hex`.
- Fix `mix format` output corrupting the buffer. With `plugins:` in
  `.formatter.exs` — every Phoenix project — a cold `mix format -` prints
  `==> dep` / `Compiling 1 file (.ex)` to stdout ahead of the formatted source,
  and those lines were written into the file. Formatting now runs under
  `MIX_QUIET=1`, and any remaining Mix progress output is refused rather than
  saved.
- Rewrite the Mix issue matchers against real Elixir 1.15+ output. Diagnostics
  are emitted as a block ending in `└─ file:line:col:`, which the previous
  patterns never matched, so compile errors produced no clickable issues.
  Issues also no longer use the file path as their message.
- Replace only the region a format actually changed, instead of the whole
  document: the caret keeps its place, and an undone format no longer discards
  the entire buffer in one step.
- Raise the format timeout to 15s. `mix format` has to boot the BEAM and load
  the project, which regularly exceeded the previous 4s on the first save
  after `deps.get` or `mix clean`.
- Resolve each task's Mix project when the task runs rather than when the task
  list is built, so umbrella apps no longer run tasks against whichever app
  happened to be focused first. Nova provides no reliable way to rebuild the
  task list on editor changes, so the cwd is resolved late instead.
- Add a `pipe` clip that inserts a `|>` step.
- Release each editor's tab-close listener along with its save listener,
  instead of retaining one per editor for the life of the workspace.
- Terminate IEx, Phoenix, and Observer processes on deactivate, and stop
  retaining their output indefinitely.
- Attach the compile issue matchers to the IEx, Phoenix, and Observer tasks.
  They compile the project on boot and print the same diagnostics `mix compile`
  does, so an identical error used to be clickable from Build and silent from
  Run.
- Refuse a second concurrent launch of the same palette command, and terminate
  running command processes — not just the persistent ones — on deactivate.
- Add Mix task assistant (compile, test, deps, format check, IEx, Observer,
  Phoenix/Ecto when detected) and command-palette actions (test at
  cursor/file/project, start IEx/Observer, open mix.exs / .formatter.exs).
- Warn once on activate when the Expert binary is missing (hover and
  project-wide completion need Expert; see README and
  `scripts/install-expert-for-nova.sh`). Discovery checks mise shims/installs,
  Homebrew, `~/.local/bin`, asdf, and Nova Tools — not only the registry PATH.
- Add optional format on save with `mix format` (enabled by default; global
  preference plus per-workspace inherit/enable/disable override).
- Add extensive offline Kernel, guard, type, standard-library, OTP, Phoenix,
  Ecto, Plug, Mix, ExUnit, and Logger completions.
- Select module APIs contextually after qualified Elixir calls.
- Replace the extension icon.
- Preserve native HEEx/HTML highlighting inside `~H` sigils while keeping the
  sigil and heredoc delimiters string-colored.
- Highlight HEEx braces and directive delimiters independently from their
  injected Elixir expressions.
- Reset inherited sigil styling at the HEEx injection boundary and use Nova's
  native HTML palette for tags, components, slots, and attributes.
- Highlight colon-prefixed HEEx directives such as `:if` as keywords instead
  of ordinary rendered HTML attributes.
- Highlight complete static HEEx `class` strings, including their quotes, with
  one consistent CSS class-selector color.
- Parse each HEEx sigil independently and include both `{…}` braces in nested
  Elixir expressions to avoid stale string styling at injection boundaries.
- Replace unsupported `any-of?` predicates that caused Nova to apply regex and
  generic string scopes to HEEx sigils.
- Give both halves of module attributes such as `@impl` one color and leave
  structural brackets in the brighter default foreground.
- Give documentation attributes such as `@moduledoc` one consistent
  documentation color across the `@`, name, and content.
- Give type and contract attributes such as `@spec`, `@type`, and `@callback`
  one consistent type color across the `@` and attribute name.
- Distinguish HEEx slots from rendered tags and Gettext framework calls from
  markup names in Panic Dark.
- Highlight Elixir atoms as symbolic values so they remain visually distinct
  in both bundled Panic themes.
- Distinguish keyword-list and struct-field keys from `nil`, booleans, and
  numeric values, and emphasize `defstruct` and `defexception` as data-shape
  declarations.
- Emphasize the pipeline operator (`|>`) as a visually distinct modifier
  instead of a generic operator.
- Use one uninterrupted keyword color for declarations, control-flow forms,
  block boundaries, and branch arrows.
- Distinguish the control-effect invocations `throw`, `raise`, `reraise`, and
  `super` from ordinary local function calls.
- Distinguish lexical directives from declarations and control-flow forms.
- Emphasize `receive` as a process-mailbox boundary and `quote`, `unquote`, and
  `unquote_splicing` as boundaries between executable code and AST data.
- Fold `~H` bodies and paired HEEx tags, components, and slots.

## 0.1.0

- Add Tree-sitter definitions for Elixir, HEEx, and EEx.
- Add highlighting, folding, symbols, injections, and core completions.
- Target Nova 14's registry-based language-server workflow.
