# Nova 14 local acceptance

Record the Nova version and test date:

- Nova version:
- Date:
- Tester:

Disable other Elixir, Go, Erlang, and Blood extensions before starting. Run:

```sh
scripts/bootstrap-test-tools.sh
scripts/build-parsers.sh
scripts/test-parsers.sh
scripts/test-fixtures.sh
scripts/build-registry.sh
scripts/validate.sh
```

## Elixir extension

- [ ] `.ex` and `.exs` select the Elixir syntax.
- [ ] Keywords, definitions, calls, modules, atoms, strings, sigils, comments, operators, and attributes highlight correctly.
- [ ] Modules and public/private functions appear in the Symbols sidebar.
- [ ] `do`/`end`, anonymous functions, collections, and clauses fold correctly.
- [ ] Comment toggling, indentation, and automatic pairs behave correctly.
- [ ] With Expert disabled, keywords, core forms, Kernel functions, guards,
  types, and local symbols complete.
- [ ] With Expert disabled, completion remains focused on stable language forms,
  Kernel functions, guards, built-in types, declarations, and local symbols.
- [ ] `.heex` selects HEEx and highlights tags, components, slots, attributes, directives, and injected Elixir.
- [ ] Inside `~H"""…"""`, only `~H` and the heredoc delimiters retain string styling; the body uses HEEx/HTML styling.
- [ ] Both braces in `{…}` use bracket styling, including multiline expressions and component attributes.
- [ ] `<% … %>` and `<%= … %>` delimiters remain visually distinct while `if`, `else`, `end`, and expression bodies use Elixir styling.
- [ ] A `~H` heredoc folds between its opening and closing delimiters.
- [ ] Paired HTML tags, function/module components, and slots fold while leaving their boundary tags visible.
- [ ] HEEx tags/components fold and appear as symbols.
- [ ] `.eex` selects EEx and highlights HTML plus injected Elixir; directives fold
  and appear as symbols.
- [ ] ExUnit `test` / `describe` names appear in the Symbols sidebar.
- [ ] Stopping Expert does not remove syntax highlighting or fallback completions.
- [ ] Format on save is on by default and formats local `.ex`, `.exs`, `.heex`,
  and `.eex` buffers with `mix format` on save.
- [ ] Disabling the global preference stops formatting; workspace override can
  force enable/disable independent of the global setting.
- [ ] Cursor/selection remains usable after a successful format-on-save.
- [ ] Missing Mix, formatter errors, and timeouts leave the original document
  and report a concise warning; identical failures stay quiet until success.
- [ ] The `pipe` clip appears under **Elixir** and expands with linked snippet
  placeholders even though the bundle omits Nova 14.1's broken `clips` category.
- [ ] Nested/umbrella project roots pick up the intended `.formatter.exs`.
- [ ] Format on save works with Expert disabled and still works with Expert
  enabled (does not require the language server).
- [ ] In a plain Mix app: Mix Build/Test/Deps/Format Check, IEx, and Observer
  tasks appear; no Phoenix/Ecto-only tasks.
- [ ] In a Phoenix + Ecto app: IEx + Phoenix, Phoenix Server, and Ecto tasks
  appear; Mix Run uses IEx-attached `phx.server`.
- [ ] Command palette shows Elixir: Test at Cursor / Test File / Test Project,
  Start Observer, Open mix.exs / .formatter.exs — and **no** Start IEx entries.
- [ ] Test at Cursor runs `mix test path:line` for an ExUnit failure location.
- [ ] Mix Test Issues click through for both plain `test/…` and umbrella
  `apps/<app>/test/…` failure paths.
- [ ] Test at Cursor / Test File in a non-test file (e.g. `lib/demo.ex`) warn
  that an ExUnit file is required instead of failing with a bare exit status.
- [ ] Non-Mix folders contribute no Mix tasks.
- [ ] **`elixir-mix-compile` multi-pattern matcher (unverified against Nova).**
  Run Mix Build on a project with both a warning and an error. Nova's docs do
  not state whether a zero-iteration `loop` aborts a match or how captures
  combine across an array, so confirm all of:
  - [ ] Each diagnostic produces exactly one issue at the right file/line/column.
  - [ ] Compile **warnings** appear as warnings, not errors.
  - [ ] Compile **errors** still appear as errors.
  - [ ] A diagnostic whose header sits directly above its `└─` line (no box
    lines between) is still matched — this is the zero-iteration loop case.
  If any of these fail, revert `elixir-mix-compile` to a single-pattern object
  with `"severity": "error"`; wrong severity is better than no diagnostics.

## Go extension

- [ ] `.go` selects Go and highlights declarations, types, calls, fields, literals, operators, and comments.
- [ ] Functions, methods, structs, interfaces, types, constants, and variables appear as symbols.
- [ ] Functions, methods, types, literals, imports, constants, and variables fold correctly.
- [ ] Comment toggling, indentation, and automatic pairs behave correctly.
- [ ] With gopls disabled, keywords, built-ins, declaration forms, and local symbols complete.
- [ ] With gopls disabled, completion remains focused on keywords, predeclared
  identifiers, declaration forms, and local symbols.
- [ ] `go.mod`, `go.work`, and `go.sum` select their exact syntaxes.
- [ ] Directives and metadata highlight; grouped directives fold where applicable.
- [ ] Stopping gopls does not remove syntax highlighting or fallback completions.
- [ ] Format on save is on by default and formats local `.go` buffers with
  toolchain `gofmt` on save.
- [ ] Disabling the global preference stops formatting; workspace override can
  force enable/disable independent of the global setting.
- [ ] `go.mod` / `go.work` / `go.sum` are not reformatted on save.
- [ ] Go clips appear under **Go** and expand with linked snippet placeholders;
  `gowg` safely rebinds its range variable for Go 1.21 projects.
- [ ] Cursor/selection remains usable after a successful format-on-save.
- [ ] Missing gofmt, syntax errors, and timeouts leave the original document
  and report a concise warning; identical failures stay quiet until success.
- [ ] Format on save works with gopls disabled and still works with gopls
  enabled (does not require the language server).

## Erlang extension

- [ ] `.erl`, `.hrl`, and `.escript` select Erlang syntax.
- [ ] `rebar.config`, `sys.config`, `.app.src`, and `.rel` select Erlang
  syntax; `vm.args` selects Erlang VM Args.
- [ ] Modules, functions, clauses, guards, records, macros, attributes,
  types/specs, maps, binaries, comprehensions, literals, and comments
  highlight correctly.
- [ ] Modules, functions, records, types, callbacks, and macros appear in the
  Symbols sidebar.
- [ ] Functions, control-flow expressions, collections, and declarations fold
  correctly.
- [ ] Comment toggling, indentation, and automatic pairs behave correctly.
- [ ] With ELP disabled, language forms, attributes, BIFs, declarations, local
  symbols, and predefined macros complete.
- [ ] `ets:`, `dets:`, and every documented core OTP qualifier show only their
  contextual API completions.
- [ ] Behaviour scaffolds insert valid callback skeletons.
- [ ] Stopping ELP does not remove syntax highlighting or fallback completions.

## Blood extension

- [ ] `.blood` files, including `package.blood`, select Blood syntax.
- [ ] `fixtures/blood/main.blood` highlights correctly, including code inside
  `${…}`, attributes, enum variants, and type arguments.
- [ ] The Symbols sidebar lists each declaration once, `fn Point.moved` appears
  as `moved`, and the namespace appears as `demo` without its keyword.
- [ ] Functions, types, `match`, and multi-line literals fold correctly.
- [ ] Comment toggling, indentation, and automatic pairs behave correctly.
- [ ] With the Blood server disabled, keywords, types, declarations, and local
  symbols complete.
- [ ] With `blood` unavailable, the extension warns once per workspace.

## Local registry and LSP

- [ ] `registry.json` imports from a local file.
- [ ] Expert appears for Elixir/HEEx/EEx and installs the correct architecture
  **from Nova's Tools UI alone** — no script, wrapper, or Custom Language
  Server path. Expert's asset is a bare binary rather than an archive, so also
  confirm it lands executable.
- [ ] After that install, `Tools/bin/expert` is a **symlink** into
  `Tools/packages/expert/` and `Tools/packages/expert/nova-receipt.json`
  exists. A regular file at `Tools/bin/expert` means a stray copy is shadowing
  the managed install.
- [ ] With no `expert` outside `Tools/bin`, Expert starts with no `erofs` error in
  the Extension Console. Record what **Location** shows for it.
- [ ] Expert starts when opening a Mix project; log reaches
  `Engine initialized for project …` (not stuck on `before engine … Ignoring`).
- [ ] Expert provides **project-wide** completion (symbols from other files),
  hover, diagnostics, formatting, and definition — not only same-file symbols.
- [ ] Expert can be disabled, re-enabled, and restarted.
- [ ] gopls appears in Tools as a `pkg:golang` capability probe. On Nova 14.1,
  attempting the managed install fails clearly with `This version does not
  support the package type "golang"`; it must not create a partial package or
  stray `Tools/bin/gopls` file.
- [ ] With gopls installed by any normal route (`mise use -g
  go:golang.org/x/tools/gopls@latest`, `brew install gopls`, or `go install`),
  Nova finds and starts it with **no** PATH setup, wrapper, or absolute
  Custom Language Server path.
- [ ] gopls provides completion, hover, diagnostics, formatting, and definition.
- [ ] gopls can be disabled, re-enabled, and restarted.
- [ ] No server binary has been copied into `~/.local/bin` or `Tools/bin`. Nova
  puts the login-shell PATH ahead of `Tools/bin`, so such a copy silently
  shadows the managed install. `Tools/bin` should contain only Nova's own
  symlinks into `Tools/packages`.
- [ ] ELP appears for Erlang and installs the correct architecture.
- [ ] ELP provides completion, hover, diagnostics, formatting, references, and
  definition. Check hover on a call in a module under `src/` (for example
  `lists:foreach` in `fixtures/erlang/src/demo_store.erl`) — working
  diagnostics alone do **not** prove ELP loaded the project.
- [ ] ELP needs no PATH setup: installed from Nova's registry it reaches `erl`
  and `escript` on its own. Confirm with
  `ps -Ewww -p $(pgrep -f 'elp server' | head -1) | tr ' ' '\n' | grep ^PATH=`
  — the OTP `bin` directory should be present even though Nova itself runs with
  `PATH=/usr/bin:/bin:/usr/sbin:/sbin`.
- [ ] ELP can be disabled, re-enabled, and restarted.
- [ ] Known, not a defect: hover returns nothing anywhere in
  `fixtures/erlang/syntax/x-in-y.erl`. It carries four `-module` forms plus
  shell transcripts, so it never parses, and it sits outside the app's source
  dirs. Its diagnostics are all genuine, and each one repeats the same
  16-entry `relatedInformation` list — upstream ELP behaviour.
- [ ] Blood appears for Blood with no package to install, and **Location** shows
  the installed `blood` with no PATH setup.
- [ ] With `fixtures/blood` open as its own project, Blood provides hover,
  diagnostics, and definition, and can be disabled, re-enabled, and restarted.
- [ ] With networking unavailable, already installed tools still start.

## Packaged bundles

- [ ] `scripts/package.sh` succeeds.
- [ ] Each generated ZIP installs cleanly as a development build.
- [ ] Icons, README, changelog, license, and notices display correctly.
- [ ] Erlang requests no process, network, or filesystem entitlements.
- [ ] Elixir and Go request only `process` plus readonly `filesystem` for
  format on save, and no network entitlement.

Do not publish, create a release, or open a registry PR until every applicable
item passes and the user gives explicit authorization.
