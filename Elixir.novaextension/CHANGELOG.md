# Changelog

## Unreleased

- Add Mix task assistant (compile, test, deps, format check, IEx, Observer,
  Phoenix/Ecto when detected) and command-palette actions (test at
  cursor/file/project, start IEx/Observer, open mix.exs / .formatter.exs).
- Warn once on activate when the Expert binary is missing (hover and
  project-wide completion need Expert; see README and
  `scripts/install-expert-for-nova.sh`). Discovery checks mise shims/installs,
  Homebrew, `~/.local/bin`, asdf, and Nova Tools — not only the registry PATH.
- Add optional format on save with `mix format` (enabled by default; global
  preference plus per-workspace inherit/enable/disable override).
- Add extensive offline Kernel, guard, type, standard-library, OTP, Phoenix,
  Ecto, Plug, Mix, ExUnit, and Logger completions.
- Select module APIs contextually after qualified Elixir calls.
- Replace the extension icon.
- Preserve native HEEx/HTML highlighting inside `~H` sigils while keeping the
  sigil and heredoc delimiters string-colored.
- Highlight HEEx braces and directive delimiters independently from their
  injected Elixir expressions.
- Reset inherited sigil styling at the HEEx injection boundary and use Nova's
  native HTML palette for tags, components, slots, and attributes.
- Highlight colon-prefixed HEEx directives such as `:if` as keywords instead
  of ordinary rendered HTML attributes.
- Highlight complete static HEEx `class` strings, including their quotes, with
  one consistent CSS class-selector color.
- Parse each HEEx sigil independently and include both `{…}` braces in nested
  Elixir expressions to avoid stale string styling at injection boundaries.
- Replace unsupported `any-of?` predicates that caused Nova to apply regex and
  generic string scopes to HEEx sigils.
- Give both halves of module attributes such as `@impl` one color and leave
  structural brackets in the brighter default foreground.
- Give documentation attributes such as `@moduledoc` one consistent
  documentation color across the `@`, name, and content.
- Give type and contract attributes such as `@spec`, `@type`, and `@callback`
  one consistent type color across the `@` and attribute name.
- Distinguish HEEx slots from rendered tags and Gettext framework calls from
  markup names in Panic Dark.
- Highlight Elixir atoms as symbolic values so they remain visually distinct
  in both bundled Panic themes.
- Distinguish keyword-list and struct-field keys from `nil`, booleans, and
  numeric values, and emphasize `defstruct` and `defexception` as data-shape
  declarations.
- Emphasize the pipeline operator (`|>`) as a visually distinct modifier
  instead of a generic operator.
- Use one uninterrupted keyword color for declarations, control-flow forms,
  block boundaries, and branch arrows.
- Distinguish the control-effect invocations `throw`, `raise`, `reraise`, and
  `super` from ordinary local function calls.
- Distinguish lexical directives from declarations and control-flow forms.
- Emphasize `receive` as a process-mailbox boundary and `quote`, `unquote`, and
  `unquote_splicing` as boundaries between executable code and AST data.
- Fold `~H` bodies and paired HEEx tags, components, and slots.

## 0.1.0

- Add Tree-sitter definitions for Elixir, HEEx, and EEx.
- Add highlighting, folding, symbols, injections, and core completions.
- Target Nova 14's registry-based language-server workflow.
