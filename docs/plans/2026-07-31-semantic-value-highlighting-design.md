# Semantic literal highlighting

## Goal

Classify predefined semantic values accurately in the Elixir and Erlang
extensions without choosing selectors to compensate for a particular theme's
palette.

## Design

Capture Elixir's `true` and `false` nodes as `value.boolean` and `nil` as
`value.null`. Capture Erlang's `true` and `false` atoms as `value.boolean`,
excluding them from the generic `value.symbol` atom rule so capture precedence
cannot erase their language-level boolean role.

Leave empty lists uncaptured as values. They are list literals in both
languages, not null values or named constants. Theme authors remain free to
give `value.boolean`, `value.null`, and `keyword` distinct colors; the language
extensions should not misclassify tokens to force that outcome.

## Validation

Add focused fixtures and query assertions for every affected value. The tests
also require structural keywords to retain `keyword`, ordinary Erlang and
Elixir atoms to retain `value.symbol`, and lists not to receive a constant or
null capture. Run the parser/query suite and full validator; inspect the result
in Nova 14 with each language server disabled first.
