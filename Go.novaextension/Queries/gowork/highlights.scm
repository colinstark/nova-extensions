; Adapted from omertuc/tree-sitter-go-work at 949a8a4 (MIT).

["replace" "go" "use"] @keyword
"=>" @operator
(comment) @comment
[(version) (go_version)] @string
[(module_path) (file_path)] @identifier.type
[(interpreted_string_literal) (raw_string_literal)] @string
(escape_sequence) @string.escape
