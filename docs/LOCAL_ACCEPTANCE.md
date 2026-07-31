# Nova 14 local acceptance

Record the Nova version and test date:

- Nova version:
- Date:
- Tester:

Disable other Elixir, Go, and Erlang extensions before starting. Run:

```sh
scripts/build-parsers.sh
scripts/bootstrap-test-tools.sh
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
- [ ] With Expert disabled, `Enum.`, `GenServer.`, `Phoenix.Controller.`,
  `Ecto.Changeset.`, and `Plug.Conn.` show only their contextual APIs.
- [ ] `.heex` selects HEEx and highlights tags, components, slots, attributes, directives, and injected Elixir.
- [ ] Inside `~H"""…"""`, only `~H` and the heredoc delimiters retain string styling; the body uses HEEx/HTML styling.
- [ ] Both braces in `{…}` use bracket styling, including multiline expressions and component attributes.
- [ ] `<% … %>` and `<%= … %>` delimiters remain visually distinct while `if`, `else`, `end`, and expression bodies use Elixir styling.
- [ ] A `~H` heredoc folds between its opening and closing delimiters.
- [ ] Paired HTML tags, function/module components, and slots fold while leaving their boundary tags visible.
- [ ] HEEx tags/components fold and appear as symbols.
- [ ] `.eex` selects EEx and highlights HTML plus injected Elixir.
- [ ] Stopping Expert does not remove syntax highlighting or fallback completions.

## Go extension

- [ ] `.go` selects Go and highlights declarations, types, calls, fields, literals, operators, and comments.
- [ ] Functions, methods, structs, interfaces, types, constants, and variables appear as symbols.
- [ ] Functions, methods, types, literals, imports, constants, and variables fold correctly.
- [ ] Comment toggling, indentation, and automatic pairs behave correctly.
- [ ] With gopls disabled, keywords, built-ins, declaration forms, and local symbols complete.
- [ ] With gopls disabled, `fmt.`, `strings.`, `http.`, `json.`, and `time.`
  show only their contextual standard-library APIs.
- [ ] `go.mod`, `go.work`, and `go.sum` select their exact syntaxes.
- [ ] Directives and metadata highlight; grouped directives fold where applicable.
- [ ] Stopping gopls does not remove syntax highlighting or fallback completions.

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

## Local registry and LSP

- [ ] `registry.json` imports from a local file.
- [ ] Expert appears for Elixir/HEEx/EEx and installs the correct architecture.
- [ ] Expert provides completion, hover, diagnostics, formatting, and definition.
- [ ] Expert can be disabled, re-enabled, and restarted.
- [ ] Nova accepts the managed `pkg:golang` gopls definition, or the documented custom-server fallback is used.
- [ ] gopls provides completion, hover, diagnostics, formatting, and definition.
- [ ] gopls can be disabled, re-enabled, and restarted.
- [ ] ELP appears for Erlang and installs the correct architecture.
- [ ] ELP provides completion, hover, diagnostics, formatting, references, and
  definition.
- [ ] ELP can be disabled, re-enabled, and restarted.
- [ ] With networking unavailable, already installed tools still start.

## Packaged bundles

- [ ] `scripts/package.sh` succeeds.
- [ ] Each generated ZIP installs cleanly as a development build.
- [ ] Icons, README, changelog, license, and notices display correctly.
- [ ] No extension requests process, network, or filesystem entitlements.

Do not publish, create a release, or open a registry PR until every applicable
item passes and the user gives explicit authorization.
