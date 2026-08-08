(call
  target: (identifier) @_definition
  (arguments (alias) @name)
  (#match? @_definition "^(defmodule|defprotocol)$")
  (#set! role module)) @subtree

(call
  target: (identifier) @_definition
  (arguments
    [(identifier) @name
     (call target: (identifier) @name)
     (binary_operator
       left: (call target: (identifier) @name)
       operator: "when")])
  (#match? @_definition "^(def|defp|defdelegate|defguard|defguardp)$")
  (#set! role function-or-method)) @subtree

(call
  target: (identifier) @_definition
  (arguments
    [(identifier) @name
     (call target: (identifier) @name)
     (binary_operator
       left: (call target: (identifier) @name)
       operator: "when")])
  (#match? @_definition "^(defmacro|defmacrop)$")
  (#set! role function)) @subtree

(call
  target: (identifier) @_definition
  (arguments (alias) @name)
  (#eq? @_definition "defimpl")
  (#set! role type)) @subtree

; ExUnit forms: the string description is what users look for in Go to Symbol.
(call
  target: (identifier) @_definition
  (arguments
    [(string (quoted_content) @name)
     (string @name)
     (charlist (quoted_content) @name)
     (charlist @name)])
  (#match? @_definition "^(test|describe)$")
  (#set! role function-or-method)) @subtree
