; Adapted from elixir-lang/tree-sitter-elixir v0.3.5 (Apache-2.0).

["%" "," ";"] @punctuation.delimiter

[(boolean)] @value.boolean
(nil) @value.null
[(integer) (float)] @value.number
(char) @value.number

(identifier) @identifier
((identifier) @comment.unused (#match? @comment.unused "^_"))
((identifier) @identifier.core
 (#match? @identifier.core "^__(MODULE|DIR|ENV|CALLER|STACKTRACE)__$"))

(comment) @comment
(interpolation "#{" @punctuation.special "}" @punctuation.special)
(escape_sequence) @string.escape
[(string) (charlist)] @string
[(atom) (quoted_atom)] @value.symbol
[(keyword) (quoted_keyword)] @identifier.key

(sigil
  (sigil_name) @_name
  quoted_start: _ @string.regex
  quoted_end: _ @string.regex
  (#match? @_name "^[rR]$")) @string.regex

; Keep injected sigil delimiters string-colored without painting over the
; language injected into their quoted content.
(sigil
  "~" @string
  (sigil_name) @_name
  quoted_start: _ @string
  quoted_end: _ @string
  (#match? @_name "^(H|LVN|HOLO|SQL|MD)$"))
(sigil
  (sigil_name) @string
  (#match? @string "^(H|LVN|HOLO|SQL|MD)$"))

; Non-injected sigils retain their normal whole-string styling.
(sigil
  (sigil_name) @_name
  quoted_start: _ @string
  quoted_end: _ @string
  (#not-match? @_name "^(H|LVN|HOLO|SQL|MD|r|R)$")) @string

((call target: (identifier) @identifier.function) @_call
 (#not-has-parent? @_call "unary_operator")
 (#not-match? @identifier.function
   "^(gettext|dgettext|ngettext|dngettext|pgettext|dpgettext)$")
 (#not-match? @identifier.function
   "^(def|defdelegate|defexception|defguard|defguardp|defimpl|defmacro|defmacrop|defmodule|defoverridable|defp|defprotocol|defstruct|alias|case|cond|for|if|import|quote|raise|receive|require|reraise|super|throw|try|unless|unquote|unquote_splicing|use|with)$"))
((call
  target: (dot right: (identifier) @identifier.function))
 (#not-match? @identifier.function
   "^(gettext|dgettext|ngettext|dngettext|pgettext|dpgettext)$"))

; Gettext helpers are framework-level calls in Phoenix templates. Panic Dark
; gives this selector a cyan color distinct from both HTML tags and strings.
(call
  target: (identifier) @identifier.decorator
  (#match? @identifier.decorator
    "^(gettext|dgettext|ngettext|dngettext|pgettext|dpgettext)$"))
(call
  target: (dot right: (identifier) @identifier.decorator)
  (#match? @identifier.decorator
    "^(gettext|dgettext|ngettext|dngettext|pgettext|dpgettext)$"))

(call
  target: (dot right: (identifier) @identifier.property)
  .)

(call
  target: (identifier) @keyword
  (#match? @keyword
    "^(def|defdelegate|defguard|defguardp|defimpl|defmacro|defmacrop|defmodule|defoverridable|defp|defprotocol)$"))

(call
  target: (identifier) @keyword
  (#match? @keyword
    "^(case|cond|for|if|try|unless|with)$"))

; Lexical directives modify the surrounding compilation environment rather
; than opening control-flow blocks.
(call
  target: (identifier) @keyword.modifier
  (#match? @keyword.modifier "^(alias|import|require|use)$"))

; Struct and exception declarations define data shape without opening a
; do/end block, so distinguish them from block-form declarations.
(call
  target: (identifier) @keyword.modifier
  (#match? @keyword.modifier "^(defexception|defstruct)$"))

; These forms mark a semantic boundary: receive enters process-mailbox
; handling, while quote and unquote cross between code and AST data.
(call
  target: (identifier) @keyword.modifier
  (#match? @keyword.modifier
    "^(quote|receive|unquote|unquote_splicing)$"))

; These remain call-shaped, but transfer control non-locally or dispatch to an
; overridden implementation. Distinguish them from ordinary local calls.
(call
  target: (identifier) @keyword.modifier
  (#match? @keyword.modifier "^(raise|reraise|super|throw)$"))

(call
  target: (identifier) @keyword
  (arguments
    [(identifier) @identifier.function.declare
     (call target: (identifier) @identifier.function.declare)
     (binary_operator
       left: (call target: (identifier) @identifier.function.declare)
       operator: "when")])
  (#match? @keyword
    "^(def|defdelegate|defguard|defguardp|defmacro|defmacrop|defp)$"))

(binary_operator operator: "|>" right: (identifier) @identifier.function)
(binary_operator
  operator: "|>"
  right: (call
    target: (dot right: (identifier) @identifier.function)))

(binary_operator operator: "|>" @keyword.modifier)
(operator_identifier) @operator
(unary_operator operator: _ @operator)
((binary_operator operator: _ @operator)
 (#not-eq? @operator "|>"))
(dot operator: _ @operator)

(stab_clause operator: "->" @keyword)

(unary_operator
  operator: "@" @identifier.key
  operand: [(identifier) @identifier.key
            (call target: (identifier) @identifier.key)])

(unary_operator
  operator: "@" @comment.doc
  operand: (call
    target: (identifier) @_attribute @comment.doc
    (arguments [(string) @comment.doc
                (charlist) @comment.doc
                (sigil) @comment.doc]))
  (#match? @_attribute "^(moduledoc|shortdoc|typedoc|doc)$"))

; Type and contract attributes define the module's static interface. Keep the
; prefix and attribute name together while allowing the declaration body to
; retain its own type, function, and value captures.
(unary_operator
  operator: "@" @identifier.type
  operand: (call
    target: (identifier) @_attribute @identifier.type)
  (#match? @_attribute
    "^(spec|type|typep|opaque|callback|macrocallback|optional_callbacks)$"))

(alias) @identifier.type
(call target: (dot left: (atom) @identifier.type))

["when" "and" "or" "not" "in" "not in" "fn" "do" "end"
 "catch" "rescue" "after" "else"] @keyword
