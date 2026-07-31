(tag
  (start_tag (tag_name) @name)
  (#set! role tag)) @subtree

(component
  (start_component (component_name) @name)
  (#set! role class)) @subtree

(slot
  (start_slot (slot_name) @name)
  (#set! role property)) @subtree
