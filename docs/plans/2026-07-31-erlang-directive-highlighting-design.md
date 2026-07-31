# Erlang directive highlighting design

## Goal

Make Erlang attributes and preprocessor directives read as special language
forms, including the leading hyphen, while keeping modules, functions, atoms,
numbers, and variables visually distinct. This applies uniformly to
declarations such as `-module`, `-export`, `-spec`, and `-type`, preprocessor
forms such as `-include` and `-define`, and custom attributes.

## Approach

Use `identifier.type.declare` for directive forms. Nova's bundled themes give
this selector a dedicated declaration color and bold emphasis, separating it
from functions and values. Because Nova does not reliably render captures on
the Erlang parser's anonymous directive tokens, also capture each named
directive parent as a fallback. Place semantic child captures before that
fallback so module names, exported functions, types, records, macros, strings,
and values retain their own selectors.

Use `identifier.type` for module names, `identifier.function` for both function
declarations and calls, `value.symbol` for ordinary atoms, `value.number` for
numbers, and `identifier.variable` for variables. Exclude all semantic-name
parents from the generic atom capture so generic value styling cannot override
modules, functions, types, records, macros, properties, or directive names.
Arithmetic subtraction and unary negation remain operators.

## Verification

Add parser-query regressions covering declaration, contract, preprocessor, and
custom directive forms. Assert the declaration fallback and the distinct
module, function, atom, number, and variable captures, while retaining an
ordinary arithmetic minus as `operator`. Run the Erlang parser/query tests and
the full repository validator before local Nova reactivation and visual checks
in both bundled dark themes.
