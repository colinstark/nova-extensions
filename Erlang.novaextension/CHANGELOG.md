# Changelog

## Unreleased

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
