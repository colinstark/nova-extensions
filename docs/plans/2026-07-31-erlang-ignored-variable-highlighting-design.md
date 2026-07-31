# Erlang ignored-variable highlighting design

## Goal

Make intentionally ignored Erlang variables visually recede while preserving
the normal emphasis for meaningful bindings.

## Semantic palette

Capture every variable whose name begins with `_` as `comment.unused`. This
includes the anonymous variable `_` and named ignored variables such as
`_Name` and `_Result`. Ordinary variables continue to use
`identifier.variable`.

Named underscore variables remain real Erlang bindings: they may be referenced
or repeated, and the compiler still enforces their matching semantics. This
change affects presentation only; parsing, symbols, completions, and language
server behavior remain unchanged.

## Query strategy

Add a specific underscore-prefixed variable capture and exclude the same names
from the generic variable capture. Avoiding overlapping selectors is important
because Nova themes may otherwise let the generic variable color override the
muted style.

Use a name predicate rather than matching only pattern-tree positions. Erlang's
underscore convention applies consistently to function arguments, nested
patterns, assignments, and subsequent references.

## Verification

Add a focused fixture containing bare anonymous variables, nested tuple
patterns, named ignored variables, a reused named ignored variable, and
ordinary bindings. Parser-query regressions must verify that underscore-prefixed
variables receive `comment.unused` without also receiving
`identifier.variable`, while ordinary variables retain their normal capture.

Run the parser/query suite and `scripts/validate.sh`, review the diff, and
activate the versioned local extension. Nova caches Tree-sitter queries, so the
manual color check requires a full Nova restart after activation.
