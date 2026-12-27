# Changelog

## Unreleased

- Update the Tree-sitter grammar to 0.23.0, which parses `F/A` in `-deprecated`
  attributes, parenthesised `::` and `:>` casts, and eqWAlizer's `:?` marker.
- Keep fallback completions to stable language forms, BIFs, types, attributes,
  macros, declaration scaffolds, and indexed local symbols; ELP owns module API
  completion.

## 0.3.0

- Warn once on activate when ELP cannot be found, and log where it resolved.
  Without ELP there is no hover, no go-to-definition, and no project-wide
  diagnostics, while highlighting and offline completions keep working — so the
  loss is easy to miss. This is the first runtime code in this bundle; it spawns
  nothing but `which` and reads no files outside the search paths it probes.
- Warn once when the workspace has a `rebar.config` but no `rebar3` on `PATH`.
  ELP runs `rebar3 as test version` to load a rebar3 project and, when that
  spawn fails, reports only `No such file or directory (os error 2)` — an error
  naming neither tool. The warning also says to fully quit and reopen Nova after
  installing, because ELP caches the failed project load and otherwise appears
  unchanged.
- Document both failures in the README, including that Nova reports the binary
  it actually resolved under Settings → Languages → Erlang → ELP as `Location`,
  and that a dangling symlink earlier on `PATH` produces `not found` there while
  staying invisible to `command -v`.

## 0.2.3

- Replace the extension icon.
- Classify the `true` and `false` atoms as boolean values while leaving empty
  and non-empty lists as list structure.

## 0.2.2

- Render every attribute and preprocessor head as a vivid semantic modifier
  instead of a theme-dependent processing directive.

## 0.2.1

- Mute anonymous and named underscore-prefixed variables while preserving their
  Erlang binding semantics.

## 0.2.0

- Distinguish executable clause arrows from type arrows.
- Highlight message send, receive, maybe, generators, and comprehension
  boundaries as semantic control-flow boundaries.
- Preserve map, type, match, arithmetic, comparison, and word operators as
  operators.

## 0.1.7

- Remove the competing function selector from directive-shaped recovery calls
  so the directive name and leading hyphen resolve to one theme color.

## 0.1.6

- Remove the Nova-unsupported `#has-parent?` predicate that prevented recovered
  tutorial directives from receiving their intended highlight captures.

## 0.1.5

- Remove the competing unary-operator capture from recovered top-level
  directives so Nova can apply the directive-prefix color to their hyphens.

## 0.1.4

- Apply recovered directive captures after generic unary operators so Nova
  preserves the directive color on the leading hyphen.

## 0.1.3

- Recognize directive-shaped top-level recovery nodes in tutorial and scratch
  files without recoloring ordinary unary calls.

## 0.1.2

- Use Nova's native paired directive selectors so the leading hyphen and name
  of every Erlang attribute and preprocessor form share one theme treatment.

## 0.1.1

- Replace the extension icon.
- Unify Erlang attribute and preprocessor directive highlighting, including
  each leading hyphen.

## 0.1.0

- Add the complete Tree-sitter Erlang grammar.
- Add highlighting, folding, symbols, indentation, comments, and pairs.
- Add rich offline Erlang, BIF, behaviour, and core OTP completions.
- Add broad Erlang source, header, escript, and term/config file detection.
- Target Nova 14's registry-based ELP workflow.
