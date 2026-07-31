# Erlang control-flow highlighting design

## Goal

Make executable flow, process boundaries, and comprehension generators easy to
scan without flattening Erlang's distinct type, map, match, and arithmetic
operators into one arrow color.

## Semantic palette

Use `keyword` for executable clause arrows (`->`) and structural control-flow
words: `begin`, `case`, `if`, `try`, `fun`, `of`, `when`, `catch`, `after`,
`else`, and `end`. Capture clause arrows through `clause_body` so type arrows
inside specifications, callbacks, and fun types remain `operator`.

Use `keyword.modifier` for semantic boundaries:

- message send `!` and the `receive` keyword;
- comprehension generators `<-`, `<:-`, `<=`, and `<:=`;
- comprehension boundaries `||` and `&&`;
- the `maybe` keyword;
- short-circuit operators `andalso` and `orelse`.

Keep map association/update (`=>`, `:=`), type annotation (`::`, `:>`), match
operators (`=`, `?=`), word operators, arithmetic, comparisons, and type arrows
as `operator`.

## Query strategy

Prefer node-specific captures over global token captures. Exclude promoted
tokens from the broad operator rule so every visible token has one effective
semantic selector. This avoids the selector collisions observed with recovered
Erlang directives in Panic Dark.

The design is syntax-only and does not depend on ELP. The language server may
add project-aware intelligence, but it must not be required for stable colors.

## Verification

Add a dedicated fixture covering function, case, if, receive/after, try/catch,
anonymous-fun, and maybe clauses; all four generator arrows; message send;
short-circuit operators; type arrows; maps; annotations; matching; and ordinary
operators. Parser-query regressions must assert the intended selectors and the
absence of competing `operator` captures on promoted tokens.

Run the complete parser/query suite and `scripts/validate.sh`, then activate the
versioned local extension. Because Nova caches Tree-sitter queries, complete the
manual color check after a full Nova restart and reactivation.
