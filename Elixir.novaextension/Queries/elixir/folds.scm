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

((sigil
  (sigil_name) @_name
  quoted_start: _ @start
  quoted_end: _ @end)
 (#match? @_name "^(H|LVN|HOLO)$")
 (#set! role tag))

[(list "[" @start "]" @end)
 (tuple "{" @start "}" @end)
 (map "{" @start "}" @end)
 (bitstring "<<" @start ">>" @end)]
