; Adapted from elixir-lang/tree-sitter-elixir v0.3.5 (Apache-2.0).

((sigil
  (sigil_name) @_name
  (quoted_content) @injection.content)
 (#any-of? @_name "H" "LVN" "HOLO")
 (#set! injection.language "heex")
 (#set! injection.combined))

((sigil
  (sigil_name) @_name
  (quoted_content) @injection.content)
 (#any-of? @_name "r" "R")
 (#set! injection.language "regex")
 (#set! injection.combined))

((sigil
  (sigil_name) @_name
  (quoted_content) @injection.content)
 (#eq? @_name "SQL")
 (#set! injection.language "sql")
 (#set! injection.combined))

((sigil
  (sigil_name) @_name
  (quoted_content) @injection.content)
 (#eq? @_name "MD")
 (#set! injection.language "markdown")
 (#set! injection.combined))
