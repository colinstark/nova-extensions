(call
  target: (identifier) @_definition
  (arguments (alias) @name)
  (#any-of? @_definition "defmodule" "defprotocol")
  (#set! role module)) @subtree

(call
  target: (identifier) @_definition
  (arguments
    [(identifier) @name
     (call target: (identifier) @name)
     (binary_operator
       left: (call target: (identifier) @name)
       operator: "when")])
  (#any-of? @_definition "def" "defp" "defdelegate" "defguard" "defguardp")
  (#set! role function-or-method)) @subtree

(call
  target: (identifier) @_definition
  (arguments
    [(identifier) @name
     (call target: (identifier) @name)
     (binary_operator
       left: (call target: (identifier) @name)
       operator: "when")])
  (#any-of? @_definition "defmacro" "defmacrop")
  (#set! role function)) @subtree

(call
  target: (identifier) @_definition
  (arguments (alias) @name)
  (#eq? @_definition "defimpl")
  (#set! role type)) @subtree
