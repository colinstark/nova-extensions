(call
  (do_block "do" @start "end" @end)
  (#set! role function-or-method))

(anonymous_function
  "fn" @start
  "end" @end
  (#set! role function))

(stab_clause
  operator: "->" @start
  right: (body) @end.after)

[(list "[" @start "]" @end)
 (tuple "{" @start "}" @end)
 (map "{" @start "}" @end)
 (bitstring "<<" @start ">>" @end)]
