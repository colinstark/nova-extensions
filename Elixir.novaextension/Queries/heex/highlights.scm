; Adapted from phoenixframework/tree-sitter-heex v0.9.0 (MIT).

["<" "<!" "</" "<:" "</:" ">" "/>" "{" "}"] @punctuation.bracket
(directive) @keyword
(comment) @comment
"=" @operator
(entity) @string
(doctype) @keyword
(ERROR) @error
[(tag_name) (slot_name)] @tag
(component_name
  [(module) @identifier.type
   (function) @identifier.function
   "." @punctuation.delimiter])
(attribute_name) @attribute
(special_attribute_name) @keyword
[(attribute_value) (quoted_attribute_value)] @string
