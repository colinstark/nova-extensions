(function_declaration
  body: (block "{" @start "}" @end)
  (#set! role function))

(method_declaration
  body: (block "{" @start "}" @end)
  (#set! role method))

(struct_type
  (field_declaration_list "{" @start "}" @end)
  (#set! role struct))
(interface_type "{" @start "}" @end (#set! role interface))
(literal_value "{" @start "}" @end)
(import_declaration
  (import_spec_list "(" @start ")" @end))
(const_declaration "(" @start ")" @end)
(var_declaration
  (var_spec_list "(" @start ")" @end))
