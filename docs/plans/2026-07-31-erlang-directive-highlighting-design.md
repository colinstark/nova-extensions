# Erlang directive highlighting design

## Goal

Make Erlang attributes and preprocessor directives read as special language
forms by highlighting each leading hyphen and directive name as one visual
unit. This applies uniformly to declarations such as `-module`, `-export`,
`-spec`, and `-type`, preprocessor forms such as `-include` and `-define`, and
custom attributes.

## Approach

Capture both the `-` token and directive-name token as `keyword.modifier`.
Match the hyphen only within explicit directive grammar nodes or `attr_name`;
never capture every hyphen globally, because arithmetic subtraction and unary
negation must remain operators.

Only directive heads receive the unified selector. Arguments and declaration
bodies retain their existing semantic captures for modules, functions, types,
records, macros, strings, and values. Remove overlapping generic keyword
captures where necessary so query ordering cannot give directive names a
different color.

## Verification

Add parser-query regressions covering declaration, contract, preprocessor, and
custom directive heads. Assert that both the prefix and name are captured as
`keyword.modifier`, and that an ordinary minus expression remains `operator`.
Run the Erlang parser/query tests and the full repository validator before
local Nova reactivation.
