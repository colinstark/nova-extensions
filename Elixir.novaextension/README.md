# Elixir for Nova

Tree-sitter language support for Elixir, HEEx, and EEx on Nova 14 or newer.

## Included without a language server

- Syntax highlighting and embedded-language highlighting
- Code folding and document symbols
- Comments, indentation, and matching pairs
- Stable language forms, Kernel functions, guards, built-in types, and sigils
- Contextual completions for common standard-library, OTP, Phoenix, Ecto,
  Plug, Mix, ExUnit, and Logger modules
- Completions for symbols indexed from the current workspace

## Semantic language features

Nova 14 can connect this syntax to
[Expert](https://expert-lsp.org/), the official Elixir language server. Expert
provides semantic completion, diagnostics, hover information, formatting, and
code navigation. A locally testable registry draft is included in the source
repository; the extension itself does not download or run tools.

## Supported files

- Elixir: `.ex`, `.exs`
- HEEx: `.heex`
- EEx: `.eex`

See `THIRD_PARTY_NOTICES.md` for parser versions and licenses.
