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

(type_spec
  name: (type_identifier) @name
  (#set! role type)) @subtree

(const_spec name: (identifier) @name (#set! role constant)) @subtree
(var_spec name: (identifier) @name (#set! role variable)) @subtree
