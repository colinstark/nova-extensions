(fun_decl
  (#set! role function-or-method)) @subtree

[
  (case_expr)
  (if_expr)
  (receive_expr)
  (try_expr)
  (maybe_expr)
  (anonymous_fun)
  (block_expr)
] @subtree

[
  (record_decl)
  (type_alias)
  (opaque)
  (nominal)
  (callback)
  (spec)
  (pp_define)
] @subtree

[(list) (tuple) (map_expr) (binary)] @subtree
