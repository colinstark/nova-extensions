# Nova queries and completions

Use Nova selector captures such as `@keyword`, `@identifier.function`,
`@identifier.type`, `@identifier.property`, `@value.boolean`, `@value.null`,
`@value.number`, `@string`, `@string.escape`, `@comment`, `@operator`,
`@punctuation.bracket`, `@punctuation.delimiter`, and `@error`. Translate
upstream captures rather than copying editor-specific names.

Nova's query engine does not document Tree-sitter's `#any-of?`,
`#not-any-of?`, or positive `#has-parent?` predicates, and Nova's bundled
queries avoid them. Use anchored `#match?` and `#not-match?` alternatives
instead. The standalone Tree-sitter CLI accepts the unsupported predicates, so
query compilation alone will not catch this compatibility problem; repository
tests reject them explicitly.

For HTML-like syntaxes, match Nova's built-in HTML selectors:
`@tag.name`, `@tag.bracket`, `@tag.attribute.name`,
`@tag.attribute.operator`, `@tag.attribute.value`,
`@tag.attribute.value.delimiter.left`,
`@tag.attribute.value.delimiter.right`, and `@tag.framework`. These selectors
are defined by Nova's bundled themes and allow the active theme to style HEEx
like native HTML instead of falling back to an enclosing string color.
HEEx `special_attribute_name` nodes are colon-prefixed framework directives
such as `:if`, `:for`, and `:let`, not rendered HTML attributes. Capture them
as `keyword`, while leaving ordinary `attribute_name` nodes on
`tag.attribute.name`.
For a static HEEx `class` attribute, capture the complete
`quoted_attribute_value` as `style.selector.class` so its content and quotes
inherit one consistent alternate color. Keep `class={…}` expressions injected
into Elixir rather than styling their contents as CSS classes.

Nova's JavaScript extension emits `@jsx.tag`, `@jsx.tag.name`,
`@jsx.tag.attribute.name`, and `@jsx.text`, but the bundled Panic themes do not
define those selectors directly. Do not use them as a drop-in HTML palette for
another syntax; their fallback can inherit the enclosing capture's color.

Symbol queries capture `@name` and normally `@subtree`, then set a role with
`#set! role`. Fold queries use `@start` and `@end` or a full `@subtree`.
For injected templates, define the outer sigil fold in the parent language and
paired tag/component/slot folds in the injected language.
Injection queries capture `@injection.content` and set `injection.language`;
the named parser must be available to Nova.

Do not apply a parent highlight such as `@string` or `@keyword` across a node
whose children are injected into another language. Parent captures can paint
over the injected language in Nova and leave nested closing delimiters with
the wrong color. Capture only the outer delimiters in the parent language:
for example, style `~H` and its quotes without styling the whole sigil, and
style `<%` / `%>` without styling the whole HEEx directive.

When injecting a template out of a string or sigil, set `injection.reset` on
the injection. Removing a whole-node parent capture is not enough: without the
reset, unstyled regions such as template text can still inherit the parent
string color.

For HEEx sigils, use a reset injection plus
native `tag.*` captures in the HEEx query. The HEEx query is shared by
standalone `.heex` documents and HEEx content injected into `~H`; only the
outer sigil delimiters and its fold belong in the Elixir query.

Do not set `injection.combined` on independent heredocs or sigils. Nova uses it
for discontinuous regions that form one logical document, which separate
template bodies are not.
HEEx `{…}` expressions should inject the entire `expression` node into Elixir,
including both braces, so neither brace sits on a nested injection boundary.
Use combined regions only for partial directives such as `<% if … do %>`,
`<% else %>`, and `<% end %>` that together form one Elixir construct.

Panic Dark styles `bracket` and `operator` with a deliberately muted
foreground. When the desired presentation is the editor's brighter base text,
leave structural brackets uncaptured rather than assigning a misleading
semantic selector solely to obtain a color. For Elixir module attributes,
capture both `@` and the attribute name with the same selector; this workspace
uses `identifier.key`, which has no separate prefix color in Panic Dark.
Documentation attributes (`@moduledoc`, `@shortdoc`, `@typedoc`, and `@doc`)
are the exception: capture their `@`, attribute name, and documentation content
as `comment.doc` so the entire construct has one consistent documentation
style.
Likewise, capture the `@` and name of type and contract attributes (`@spec`,
`@type`, `@typep`, `@opaque`, `@callback`, `@macrocallback`, and
`@optional_callbacks`) as `identifier.type`, while leaving their declaration
bodies available for more precise nested captures.

Erlang attributes and preprocessor forms are unified directive heads. Capture
both the leading `-` and directive name as `keyword.modifier`, including
`-spec`, `-type`, and custom attributes. Nova themes may render
`processing.directive` like comments, while the modifier selector keeps these
structural forms vivid in the same way as Elixir's `defstruct`. Exclude module,
function, type, record, macro, property, and directive-name parents from the
generic atom capture so `value.symbol` cannot override their more specific
selectors. Tutorial and scratch files may make the parser recover a later
`-module(...)` as a top-level unary call; match
only known directive names in that recovery shape and exclude the same names
from the generic operator/function captures. Do not use the unsupported
positive `#has-parent?` predicate to constrain this recovery shape, and do not
leave an overlapping `operator` capture on the recovered hyphen: Nova retains
the operator style for an anonymous token even when the directive capture has
higher priority or appears later in the query.
Likewise, exclude known recovery directive names from the generic call capture;
otherwise `identifier.function` overrides `keyword.modifier` and makes the name
differ from its prefix.

Erlang's bare `_` and named underscore-prefixed variables conventionally mark
ignored values. Capture them as `comment.unused` and exclude the same names
from the generic `identifier.variable` capture so themes cannot override the
muted presentation. Apply this by variable name rather than only in patterns:
named underscore variables remain real bindings, but their visual treatment
should consistently communicate the author's intent. Exclude macro and
directive-name positions whose `var` nodes are identifiers rather than Erlang
variables.

HEEx slots (`<:name>`) are framework structure rather than rendered HTML.
Capture their delimiters as `tag.framework` and their names as
`tag.framework.name` so themes can distinguish them from tags and components.
When a framework helper must be visually distinct but Nova's theme gives
`identifier.function` the same color as `tag.name`, first exclude it from the
generic function capture, then apply one deliberate framework-oriented
selector. Avoid overlapping selectors whose outcome depends on theme rule
order.

Elixir atoms are symbolic values, not constant identifiers. Capture `atom` and
`quoted_atom` as `value.symbol`; `identifier.constant` collapses to ordinary
white text in Panic Palette. Capture `keyword` and `quoted_keyword` as
`identifier.key`, however, because they act as keys. Panic themes deliberately
reuse value colors, so treating keys as symbols makes struct defaults such as
`name: nil` or `retries: 3` visually collapse into one color.

Use literal-value selectors according to language semantics rather than a
bundled theme's current palette. Capture booleans as `value.boolean` and
Elixir's `nil` as `value.null`. Erlang represents `true` and `false` as atoms,
so exclude them from the generic `value.symbol` atom capture before assigning
`value.boolean`. Leave empty lists as list structure; they are neither null
values nor named constants.

Capture `defstruct` and `defexception` as `keyword.modifier`. They declare data
shape without opening a `do`/`end` block and benefit from being distinct from
block-form declarations while retaining keyword semantics.

Capture the Elixir pipeline operator (`|>`) as `keyword.modifier` and exclude
it from the generic `operator` capture. The pipeline is a primary reading
boundary in idiomatic Elixir, and overlapping operator/modifier captures make
the final theme style dependent on query ordering.

Tree-sitter Elixir represents language forms such as `def`, `if`, `case`, and
`try` as calls. Exclude their names from the generic `identifier.function`
capture before assigning `keyword`; otherwise themes may let the function rule
override the intended control-flow color. Use the same `keyword` selector for
declaration forms, control-flow forms, block words (`do`, `else`, `catch`,
`after`, `end`), and stab arrows (`->`) so a block's visual structure remains
continuous.

Calls such as `throw`, `raise`, `reraise`, and `super` are syntactically
call-shaped but transfer control non-locally or dispatch to an overridden
implementation. Exclude this small set from the generic function capture and
capture it as `keyword.modifier` so it remains distinct from ordinary local
calls. Do not generalize this to every imported Kernel function: Tree-sitter
cannot resolve whether an unqualified call is local, imported, or shadowed.

Distinguish lexical directives (`alias`, `import`, `require`, and `use`) with
`keyword.modifier`. They alter the surrounding compilation environment but do
not form a block. Keep declaration forms on plain `keyword` so `def … do …
end` and `defmodule … do … end` retain one continuous structural color.

Semantic boundaries are deliberate visual exceptions among control forms.
Capture `receive` as `keyword.modifier` to mark entry into process-mailbox
handling, and use the same treatment for `quote`, `unquote`, and
`unquote_splicing` as they cross between executable code and AST data. Keep
their surrounding `do`, clause arrows, optional `after`, and `end` on the
ordinary structural keyword color.

Completion XML uses a `<completions>` root, providers, and namespaced sets.
General providers exclude `string, comment`, match language identifiers, and
request local `<symbols>`, `<identifiers />`, and static sets. Static sets cover
stable core constructs only, with small insertion behaviors where predictable.
