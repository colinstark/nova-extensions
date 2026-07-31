; Adapted from elixir-lang/tree-sitter-elixir v0.3.5 (Apache-2.0).

["%" "," ";"] @punctuation.delimiter
["(" ")" "[" "]" "{" "}" "<<" ">>"] @punctuation.bracket

[(boolean)] @value.boolean
(nil) @value.null
[(integer) (float)] @value.number
(char) @value.number

(identifier) @identifier
((identifier) @comment.unused (#match? @comment.unused "^_"))
((identifier) @identifier.core
 (#any-of? @identifier.core "__MODULE__" "__DIR__" "__ENV__" "__CALLER__" "__STACKTRACE__"))

(comment) @comment
(interpolation "#{" @punctuation.special "}" @punctuation.special)
(escape_sequence) @string.escape
[(string) (charlist)] @string
[(atom) (quoted_atom) (keyword) (quoted_keyword)] @identifier.constant

(sigil
  (sigil_name) @_name
  quoted_start: _ @string.regex
  quoted_end: _ @string.regex
  (#match? @_name "^[rR]$")) @string.regex
(sigil
  quoted_start: _ @string
  quoted_end: _ @string) @string

(call target: (identifier) @identifier.function)
(call
  target: (dot right: (identifier) @identifier.function))
(call
  target: (dot right: (identifier) @identifier.property)
  .)

(call
  target: (identifier) @keyword
  (#any-of? @keyword
    "def" "defdelegate" "defexception" "defguard" "defguardp" "defimpl"
    "defmacro" "defmacrop" "defmodule" "defoverridable" "defp"
    "defprotocol" "defstruct"))

(call
  target: (identifier) @keyword
  (#any-of? @keyword
    "alias" "case" "cond" "for" "if" "import" "quote" "raise" "receive"
    "require" "reraise" "super" "throw" "try" "unless" "unquote"
    "unquote_splicing" "use" "with"))

(call
  target: (identifier) @keyword
  (arguments
    [(identifier) @identifier.function.declare
     (call target: (identifier) @identifier.function.declare)
     (binary_operator
       left: (call target: (identifier) @identifier.function.declare)
       operator: "when")])
  (#any-of? @keyword
    "def" "defdelegate" "defguard" "defguardp" "defmacro" "defmacrop" "defp"))

(binary_operator operator: "|>" right: (identifier) @identifier.function)
(binary_operator
  operator: "|>"
  right: (call
    target: (dot right: (identifier) @identifier.function)))

[(operator_identifier)
 (unary_operator operator: _ @operator)
 (binary_operator operator: _ @operator)
 (dot operator: _ @operator)
 (stab_clause operator: _ @operator)]

(unary_operator
  operator: "@" @identifier.property
  operand: [(identifier) @identifier.property
            (call target: (identifier) @identifier.property)])

(unary_operator
  operator: "@" @comment.doc
  operand: (call
    target: (identifier) @_attribute
    (arguments [(string) @comment.doc
                (charlist) @comment.doc
                (sigil) @comment.doc]))
  (#any-of? @_attribute "moduledoc" "typedoc" "doc"))

(alias) @identifier.type
(call target: (dot left: (atom) @identifier.type))

["when" "and" "or" "not" "in" "not in" "fn" "do" "end"
 "catch" "rescue" "after" "else"] @keyword
