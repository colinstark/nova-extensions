; Adapted from tree-sitter/tree-sitter-go v0.25.0 (MIT).

; Builtins and ordinary calls are kept mutually exclusive rather than relying
; on Nova's capture precedence: without the #not-match? guard, `len(x)` is
; captured as both identifier.function and identifier.core.
(call_expression
  function: (identifier) @identifier.function
  (#not-match? @identifier.function
    "^(append|cap|clear|close|complex|copy|delete|imag|len|make|max|min|new|panic|print|println|real|recover)$"))
(call_expression
  function: (identifier) @identifier.core
  (#match? @identifier.core "^(append|cap|clear|close|complex|copy|delete|imag|len|make|max|min|new|panic|print|println|real|recover)$"))
(call_expression
  function: (selector_expression field: (field_identifier) @identifier.function))

(function_declaration name: (identifier) @identifier.function.declare)
(method_declaration name: (field_identifier) @identifier.function.declare)
(type_identifier) @identifier.type
(field_identifier) @identifier.property
(package_identifier) @identifier.type
(identifier) @identifier

["--" "-" "-=" ":=" "!" "!=" "..." "*" "*=" "/" "/=" "&" "&&" "&="
 "%" "%=" "^" "^=" "+" "++" "+=" "<-" "<" "<<" "<<=" "<=" "=" "=="
 ">" ">=" ">>" ">>=" "|" "|=" "||" "~"] @operator

["break" "case" "chan" "const" "continue" "default" "defer" "else"
 "fallthrough" "for" "func" "go" "goto" "if" "import" "interface" "map"
 "package" "range" "return" "select" "struct" "switch" "type" "var"] @keyword

[(interpreted_string_literal) (raw_string_literal) (rune_literal)] @string
(escape_sequence) @string.escape
[(int_literal) (float_literal) (imaginary_literal)] @value.number
[(true) (false)] @value.boolean
[(nil)] @value.null
(iota) @identifier.core
(comment) @comment
