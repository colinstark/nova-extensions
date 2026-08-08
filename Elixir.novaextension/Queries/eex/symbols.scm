; Document symbols for EEx directives. The code body is the only named content
; the grammar exposes; keep roles light so the symbol list is skimmable.

(directive
  (code) @name
  (#set! role function)) @subtree

(output_directive
  (code) @name
  (#set! role function)) @subtree
