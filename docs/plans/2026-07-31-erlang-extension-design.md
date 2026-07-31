# Erlang Nova Extension Design

## Context

This repository currently ships independently publishable Nova 14 extensions
for Elixir and Go. Erlang should be a third peer extension rather than another
syntax bundled with Elixir. It must remain useful without a language server and
gain project-aware intelligence when ELP is available.

## Goals

- Add an independently versioned `Erlang.novaextension`.
- Use the complete, pinned WhatsApp Tree-sitter Erlang grammar.
- Support Erlang source, headers, escripts, and common term/config files.
- Provide broad, stable offline language and core OTP completions.
- Integrate ELP through a local Nova 14 tool registry draft.
- Keep highlighting, folding, symbols, and fallback completion independent of
  ELP installation and runtime health.

## Extension architecture

The bundle uses the stable lowercase Nova syntax name `erlang` for `.erl`,
`.hrl`, `.escript`, `rebar.config`, `sys.config`, `.app.src`, and `.rel`.
Because `vm.args` is line-oriented runtime configuration rather than Erlang
source or an Erlang term, it uses a companion `erlang-vm-args` syntax with
correct comments and flag completion. The parser is pinned in
`config/parsers.json`, built through
`scripts/build-parsers.sh`, compiled for Apple Silicon and Intel, linked to
SyntaxKit, combined into a universal dylib, and ad-hoc signed.

The extension contains no runtime JavaScript, main script, or entitlements.
Its manifest, documentation, license, notices, icons, syntax, queries, and
completion definitions live entirely within `Erlang.novaextension`.

## Syntax and editor behavior

Upstream Tree-sitter queries provide a coverage baseline, but captures are
translated and refined for Nova selectors. Highlighting covers modules,
functions, remote calls, variables, atoms, records and fields, macros,
attributes, guards, types and specs, callbacks, operators, literals, strings,
sigils, comments, preprocessor forms, and current Erlang/OTP syntax.

Symbol queries expose modules, functions, types, opaque types, callbacks,
records, and macros where the grammar provides stable named nodes. Fold
queries cover clauses, control-flow blocks, anonymous functions, collection
literals, declarations, and multiline preprocessor regions. Syntax XML also
provides indentation, comment toggling, matching pairs, injection aliases, and
file detection.

## Offline completions

The primary provider combines Nova-indexed local symbols and identifiers with
namespaced static sets for language forms, attributes, predefined macros,
built-in types, auto-imported BIFs, declarations, and OTP behaviour
scaffolding.

Contextual providers narrow suggestions after Erlang-specific prefixes and
module qualifiers. The bundled core OTP catalog includes `erlang`, `ets`,
`dets`, `lists`, `maps`, `sets`, `gb_sets`, `proplists`, `binary`, `string`,
`unicode`, `io`, `io_lib`, `file`, `filename`, `code`, `application`,
`supervisor`, `gen_server`, `gen_statem`, `proc_lib`, `sys`, `timer`,
`calendar`, `logger`, and `rand`. Entries use stable function signatures and
insertion placeholders. ELP remains authoritative for the installed OTP
version, less-common modules, dependencies, and project code.

## ELP integration

Nova 14 connects the `erlang` syntax to ELP through separate local registry
definitions. The draft pins an official ELP release, provides Apple Silicon
and Intel macOS assets built against OTP 27.3, launches `elp server`, and uses
`rebar.config`, `erlang.mk`, and `.git` as project roots.

Homebrew and custom-server instructions provide fallbacks for users who need a
different ELP build. The extension does not download, redistribute, configure,
or launch ELP itself.

## Validation

Automated tests build the pinned parser, run its upstream corpus, compile every
query against the exact grammar, and parse representative Erlang and OTP
fixtures. Fixtures exercise modules, headers, records, macros, callbacks,
types, guards, comprehensions, binaries, maps, processes, behaviours, ETS,
DETS, escripts, and supported term/config files.

Repository validation and packaging treat Erlang as a third independent
bundle. Completion XML and provider/set relationships are checked
structurally. Local acceptance tests syntax-only behavior first, including
contextual core OTP completion, and then verifies ELP completion, diagnostics,
hover, formatting, navigation, restart, disable, crash fallback, and offline
startup. Publication, releases, pull requests, and external registry
submission remain out of scope without separate authorization.
