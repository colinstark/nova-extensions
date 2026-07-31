; Adapted from camdencheek/tree-sitter-go-mod v1.1.0 (MIT).

["require" "replace" "go" "toolchain" "exclude" "retract" "module"] @keyword
"=>" @operator
(comment) @comment
[(version) (go_version)] @string
[(module_path) (file_path)] @identifier.type
[(interpreted_string_literal) (raw_string_literal)] @string
(escape_sequence) @string.escape
