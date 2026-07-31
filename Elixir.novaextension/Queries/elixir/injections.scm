; Adapted from elixir-lang/tree-sitter-elixir v0.3.5 (Apache-2.0).

((sigil
  (sigil_name) @_name
 (quoted_content) @injection.content)
 (#match? @_name "^(H|LVN|HOLO)$")
 (#set! injection.language "heex")
 (#set! injection.reset))

((sigil
  (sigil_name) @_name
  (quoted_content) @injection.content)
 (#match? @_name "^[rR]$")
 (#set! injection.language "regex")
 (#set! injection.reset))

((sigil
  (sigil_name) @_name
  (quoted_content) @injection.content)
 (#eq? @_name "SQL")
 (#set! injection.language "sql")
 (#set! injection.reset))

((sigil
  (sigil_name) @_name
  (quoted_content) @injection.content)
 (#eq? @_name "MD")
 (#set! injection.language "markdown")
 (#set! injection.reset))
