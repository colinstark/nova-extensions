(function_declaration
  name: (identifier) @name
  (#set! role function)) @subtree

(method_declaration
  name: (field_identifier) @name
  (#set! role method)) @subtree

(type_declaration
  (type_spec
    name: (type_identifier) @name
    type: (struct_type))
  (#set! role struct)) @subtree

(type_declaration
  (type_spec
    name: (type_identifier) @name
    type: (interface_type))
  (#set! role interface)) @subtree

; Named types other than structs and interfaces: aliases, funcs, maps, slices,
; channels, and generic instantiations. struct_type and interface_type are
; deliberately excluded — an unconstrained (type_spec) here also matches the
; two patterns above, listing every struct and interface twice in Nova's
; symbol list and Go to Symbol.
(type_spec
  name: (type_identifier) @name
  type: [
    (array_type)
    (channel_type)
    (function_type)
    (generic_type)
    (map_type)
    (negated_type)
    (parenthesized_type)
    (pointer_type)
    (qualified_type)
    (slice_type)
    (type_identifier)
  ]
  (#set! role type)) @subtree

; `type Alias = Other` parses as type_alias, not type_spec, so aliases were
; absent from the symbol list entirely.
(type_alias
  name: (type_identifier) @name
  (#set! role type)) @subtree

(const_spec name: (identifier) @name (#set! role constant)) @subtree
(var_spec name: (identifier) @name (#set! role variable)) @subtree
