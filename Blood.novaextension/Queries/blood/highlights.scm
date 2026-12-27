; Adapted from editors/tree-sitter in anomalyco/blood (MIT).
;
; Rules are kept mutually exclusive instead of relying on capture precedence.

(doc_comment) @comment.doc
[(line_comment) (shebang)] @comment

; Capture a string's parts, not the whole node, so the code inside `${…}` does
; not inherit the string color.
(string "\"" @string)
[(string_content) (string_dollar_raw)] @string
[(raw_string) (block_string) (bytes_string) (c_string) (char)] @string
[(escape_sequence) (string_dollar)] @string.escape
(interpolation_name) @identifier.variable
(dollar_hole "$" @operator)

(number) @value.number
(boolean) @value.boolean

[
  "if" "else" "match" "loop" "while" "for" "continue" "return" "break"
  "try" "catch" "fail" "assert" "provide" "defer" "errdefer"
  "scope" "fork" "all" "race" "race_ok" "with_timeout"
] @keyword.condition

[
  "namespace" "struct" "enum" "const" "test" "prop" "trait" "impl" "type"
  "service" "layer" "bundle" "fn" "let"
] @keyword.construct
(manifest_item ["Package" "Workspace"] @keyword.construct)

[
  "shareable" "extern" "default" "linear" "dyn" "mut" "move" "view"
  "requires" "ensures" "needs" "fails" "where" "from" "in" "is" "as"
] @keyword.modifier
[(visibility) (quote_open)] @keyword.modifier
(self) @keyword.self

(attribute "@" @identifier.decorator)
(attribute [(identifier) (raw_identifier)] @identifier.decorator)
(pin) @identifier.decorator

; Types
[(scalar_type) (self_type)] @identifier.type.builtin
(type_segment [(identifier) (raw_identifier)] @identifier.type)
(brace_list [(identifier) (raw_identifier)] @identifier.type)
(namespace_item [(identifier) (raw_identifier)] @identifier.type)
(type_parameter name: [(identifier) (raw_identifier)] @identifier.type)
[
  (struct_item [(identifier) (raw_identifier)] @identifier.type.declare)
  (enum_item [(identifier) (raw_identifier)] @identifier.type.declare)
  (trait_item [(identifier) (raw_identifier)] @identifier.type.declare)
  (type_item [(identifier) (raw_identifier)] @identifier.type.declare)
  (service_item [(identifier) (raw_identifier)] @identifier.type.declare)
  (layer_item [(identifier) (raw_identifier)] @identifier.type.declare)
  (bundle_item [(identifier) (raw_identifier)] @identifier.type.declare)
]

; `fn Line.total` names its receiver type first; only the last part is the
; function. Anchored patterns leave out the `name:` field, which would stop
; Tree-sitter after the first part.
(fn_item
  [(identifier) (raw_identifier)] @identifier.type
  . ".")
(fn_item
  [(identifier) (raw_identifier)] @identifier.function.declare
  . [(type_parameters) (parameters)])

; Values
(const_item [(identifier) (raw_identifier)] @identifier.constant)
(parameter name: [(identifier) (raw_identifier)] @identifier.argument)
(closure_parameter name: [(identifier) (raw_identifier)] @identifier.argument)
(block_params name: [(identifier) (raw_identifier)] @identifier.argument)
(field name: [(identifier) (raw_identifier)] @identifier.property)
(field_initializer name: [(identifier) (raw_identifier)] @identifier.property)
(argument label: [(identifier) (raw_identifier)] @identifier.property)
(attribute_argument key: [(identifier) (raw_identifier)] @identifier.property)

; The grammar cannot tell `value.field` from `package.module`, so every later
; lowercase part of a path is styled as a property.
((path
  (path_segment)
  (path_segment [(identifier) (raw_identifier)] @identifier.property))
  (#not-match? @identifier.property "^[A-Z]"))
((path_segment (identifier) @identifier.constant)
  (#match? @identifier.constant "^[A-Z][A-Z0-9_]+$"))
((path_segment (identifier) @identifier.type)
  (#match? @identifier.type "^[A-Z]")
  (#not-match? @identifier.type "^[A-Z][A-Z0-9_]+$"))

((member_expr property: [(identifier) (raw_identifier)] @identifier.property) @_member
  (#not-match? @identifier.property "^[A-Z]")
  (#not-has-parent? @_member "call_expr")
  (#not-has-parent? @_member "generic_call_expr")
  (#not-has-parent? @_member "call_block_expr")
  (#not-has-parent? @_member "applied_head"))
((member_expr property: (identifier) @identifier.type)
  (#match? @identifier.type "^[A-Z]"))
((applied_member_expr property: (identifier) @identifier.type)
  (#match? @identifier.type "^[A-Z]"))

; Enum variants. `.None` is the empty value, as `None` is in Rust.
(variant name: [(identifier) (raw_identifier)] @identifier.type)
((implicit_variant [(identifier) (raw_identifier)] @identifier.type)
  (#not-match? @identifier.type "^None$"))
((implicit_variant (identifier) @value.null)
  (#match? @value.null "^None$"))

; Calls. Uppercase callees build an enum variant and are styled above.
((call_expr
  function: (primary (path (path_segment [(identifier) (raw_identifier)] @identifier.function) .)))
  (#not-match? @identifier.function "^[A-Z]"))
((generic_call_expr
  function: (primary (path (path_segment [(identifier) (raw_identifier)] @identifier.function) .)))
  (#not-match? @identifier.function "^[A-Z]"))
((call_expr
  function: (member_expr property: [(identifier) (raw_identifier)] @identifier.method))
  (#not-match? @identifier.method "^[A-Z]"))
((generic_call_expr
  function: (member_expr property: [(identifier) (raw_identifier)] @identifier.method))
  (#not-match? @identifier.method "^[A-Z]"))

; Calls whose only argument is a trailing closure: `xs.retain { x => … }`.
((call_block_expr
  function: (path (path_segment [(identifier) (raw_identifier)] @identifier.function) .))
  (#not-match? @identifier.function "^[A-Z]"))
((applied_head
  (primary (path (path_segment [(identifier) (raw_identifier)] @identifier.function) .)))
  (#not-match? @identifier.function "^[A-Z]"))
((call_block_expr
  function: (member_expr property: [(identifier) (raw_identifier)] @identifier.method))
  (#not-match? @identifier.method "^[A-Z]"))
((applied_head
  (member_expr property: [(identifier) (raw_identifier)] @identifier.method))
  (#not-match? @identifier.method "^[A-Z]"))

; `<` and `>` around type arguments are brackets, so match operators only where
; they operate.
(binary_expr
  ["+" "-" "*" "/" "%" "&" "|" "^" "==" "!=" "<" "<=" ">" ">=" "<<" ">>"
   "&&" "||" "??" ".." "..="] @operator)
(assignment_expr
  ["=" "+=" "-=" "*=" "/=" "%=" "&=" "|=" "^=" "<<=" ">>="] @operator)
(unary_expr ["!" "-" "~"] @operator)
(question_expr "?" @operator)
(let_statement "=" @operator)
(spread ".." @operator)
["->" "=>"] @operator
