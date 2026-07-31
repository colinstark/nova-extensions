(module_attribute
  name: (atom) @name
  (#set! role module)) @subtree

(fun_decl
  clause: (function_clause
    name: (atom) @name)
  (#set! role function-or-method)) @subtree

(type_alias
  name: (type_name
    name: (atom) @name)
  (#set! role type)) @subtree

(opaque
  name: (type_name
    name: (atom) @name)
  (#set! role type)) @subtree

(nominal
  name: (type_name
    name: (atom) @name)
  (#set! role type)) @subtree

(callback
  fun: (atom) @name
  (#set! role function)) @subtree

(record_decl
  name: (atom) @name
  (#set! role struct)) @subtree

(pp_define
  lhs: (macro_lhs
    name: [(var) (atom)] @name)
  (#set! role constant)) @subtree
