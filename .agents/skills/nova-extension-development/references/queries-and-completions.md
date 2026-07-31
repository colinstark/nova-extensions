# Nova queries and completions

Use Nova selector captures such as `@keyword`, `@identifier.function`,
`@identifier.type`, `@identifier.property`, `@value.boolean`, `@value.null`,
`@value.number`, `@string`, `@string.escape`, `@comment`, `@operator`,
`@punctuation.bracket`, `@punctuation.delimiter`, `@tag`, `@attribute`, and
`@error`. Translate upstream captures rather than copying editor-specific names.

Symbol queries capture `@name` and normally `@subtree`, then set a role with
`#set! role`. Fold queries use `@start` and `@end` or a full `@subtree`.
Injection queries capture `@injection.content` and set `injection.language`;
the named parser must be available to Nova.

Completion XML uses a `<completions>` root, providers, and namespaced sets.
General providers exclude `string, comment`, match language identifiers, and
request local `<symbols>`, `<identifiers />`, and static sets. Static sets cover
stable core constructs only, with small insertion behaviors where predictable.
