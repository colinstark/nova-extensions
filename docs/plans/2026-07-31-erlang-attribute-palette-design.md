# Erlang attribute palette design

## Goal

Make Erlang attribute and preprocessor heads vivid and recognizably structural
across Nova themes instead of allowing themes to render them like comments.

## Semantic palette

Capture both the leading `-` and directive name as `keyword.modifier`. This is
the same selector used for Elixir's `defstruct`: visually distinct from
ordinary functions, values, comments, and structural control-flow keywords
without implying that attributes are executable calls.

Apply the palette uniformly to built-in attributes, type and contract forms,
preprocessor forms, and custom attributes. Examples include `-module`,
`-export`, `-spec`, `-type`, `-define`, and project-specific metadata.

Only the directive head changes. Module names, exported functions, arities,
macro names, strings, types, and other arguments retain their existing
semantic selectors.

## Query strategy

Replace the paired `processing.directive.prefix` and `processing.directive`
captures with `keyword.modifier`. Use the same selector on recovered
directive-shaped unary calls in tutorial and scratch files. Preserve the
existing exclusions that prevent generic operator and function captures from
overriding recovered directive heads.

## Verification

Update the directive fixtures and regressions to require `keyword.modifier` on
every directive name and leading hyphen, with no remaining
`processing.directive` captures. Verify both well-formed modules and recovered
tutorial fragments. Continue asserting that arithmetic minus remains an
operator, ordinary unary calls remain functions, and directive arguments keep
their specialized colors.

Run the complete parser/query suite and `scripts/validate.sh`, review the diff,
and activate the versioned local extension. Nova caches Tree-sitter queries, so
manual verification requires a full restart and reactivation.
