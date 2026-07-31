# Extensive offline completions for Elixir and Go

## Context

The Erlang extension remains useful without ELP because its completion bundle
combines workspace symbols with stable language constructs and contextual OTP
module APIs. Elixir and Go currently provide only keywords, predeclared values,
common declarations, and indexed symbols.

## Decision

Use curated static completion catalogs selected by Tree-sitter context. This
matches Erlang's predictable offline behavior without generating release
artifacts from whichever toolchain happens to be installed.

Elixir gains stable Kernel functions, guards, types, attributes, sigils, and
module-qualified APIs. Its contextual catalog covers commonly used standard
library modules plus Logger, Mix, ExUnit, Phoenix, Ecto, and Plug. Go gains
package-qualified APIs for commonly used standard-library packages. Go
third-party packages are deliberately excluded because import aliases and API
versions make static suggestions unreliable.

## Architecture

Keep each extension's existing general provider for local symbols and global
language constructs. Add one dot-triggered provider per language that captures
the qualifier before the cursor and selects a namespaced set such as
`elixir.module.Enum` or `go.package.http`. Completion entries show callable
arity in their descriptions and append an editable argument placeholder.

Static catalogs remain inside their independently publishable extension. The
validator asserts that every documented core catalog exists, while manual Nova
acceptance verifies the behavior with Expert and gopls disabled and enabled.

## Boundaries

- No runtime JavaScript or legacy `LanguageClient` integration.
- No downloaded documentation or generated machine-specific catalog.
- No attempt to infer Go import aliases or Elixir aliases renamed with `as:`.
- No third-party Go APIs.
- No replacement for semantic, project-aware language-server completion.

## Verification

Parse all completion XML, validate provider references and required catalogs,
run the repository validator, and inspect the changed files. In Nova 14,
confirm contextual suggestions after representative qualifiers and confirm
that language-server completion still composes correctly when enabled.
