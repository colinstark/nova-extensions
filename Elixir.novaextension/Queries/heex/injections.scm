; Adapted from phoenixframework/tree-sitter-heex v0.9.0 (MIT).

((directive
  [(partial_expression_value)
   (ending_expression_value)] @injection.content)
 (#set! injection.language "elixir")
 (#set! injection.include-children)
 (#set! injection.combined))

((directive (expression_value) @injection.content)
 (#set! injection.language "elixir"))

((expression (expression_value) @injection.content)
 (#set! injection.language "elixir")
 (#set! injection.include-children))

((tag
  (start_tag (tag_name) @_name)
  (text) @injection.content
  (end_tag))
 (#eq? @_name "style")
 (#set! injection.language "css")
 (#set! injection.combined))

((tag
  (start_tag (tag_name) @_name)
  (text) @injection.content
  (end_tag))
 (#eq? @_name "script")
 (#set! injection.language "javascript")
 (#set! injection.combined))
