; Adapted from tree-sitter-grammars/tree-sitter-go-sum v1.0.0 (MIT).

["alpha" "beta" "dev" "pre" "rc" "+incompatible"] @keyword
(module_path) @identifier.type
(module_version) @string
(hash_version) @attribute
(hash) @string
[(number) (number_with_decimal) (hex_number)] @value.number
(checksum "go.mod" @string)
[":" "." "-" "/"] @punctuation.delimiter
