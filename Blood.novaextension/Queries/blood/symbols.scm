; Item names can be dotted (`fn Line.total`) and the
; grammar gives every part its own `name`. The anchors keep only the last part;
; without them each part would be listed as a separate symbol. Leave the `name:`
; field out of anchored patterns: with it, Tree-sitter only tries the first part
; and dotted items disappear.

; A namespace has nothing after its last part to anchor to, so take the whole
; declaration and strip the keyword, which also keeps the full dotted path.
((namespace_item) @name @subtree
  (#strip! @name "^namespace\\s+")
  (#set! role module))

(fn_item
  [(identifier) (raw_identifier)] @name
  . [(type_parameters) (parameters)]
  (#set! role function-or-method)) @subtree

(struct_item
  [(identifier) (raw_identifier)] @name . ["{" (type_parameters)]
  (#set! role struct)) @subtree

(enum_item
  [(identifier) (raw_identifier)] @name . ["{" (type_parameters)]
  (#set! role enum)) @subtree

(trait_item
  [(identifier) (raw_identifier)] @name . ["{" (type_parameters)]
  (#set! role interface)) @subtree

(service_item
  [(identifier) (raw_identifier)] @name
  . ["{" "default" (type_parameters)]
  (#set! role interface)) @subtree

(layer_item
  [(identifier) (raw_identifier)] @name . [":" "=" (parameters)]
  (#set! role class)) @subtree

(bundle_item
  [(identifier) (raw_identifier)] @name . "="
  (#set! role type)) @subtree

(type_item
  [(identifier) (raw_identifier)] @name . ["=" (type_parameters)]
  (#set! role type)) @subtree

(impl_item
  trait: (type_path) @name
  (#set! role category)) @subtree

(const_item
  [(identifier) (raw_identifier)] @name . ":"
  (#set! role constant)) @subtree

; The description is what users look for in Go to Symbol.
(test_item
  name: (string) @name
  (#set! role function)) @subtree
