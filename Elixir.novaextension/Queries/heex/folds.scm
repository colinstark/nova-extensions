(tag
  (start_tag ">" @start)
  (end_tag "</" @end)
  (#set! role tag))

(component
  (start_component ">" @start)
  (end_component "</" @end)
  (#set! role tag))

(slot
  (start_slot ">" @start)
  (end_slot "</:" @end)
  (#set! role tag))
