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
- Optional format on save via the project's `mix format`

## Format on save

Format on save is **enabled by default**. Disable it in Extension Preferences,
or override it per workspace (inherit / enable / disable).

When enabled, saving a local `.ex`, `.exs`, `.heex`, or `.eex` file runs:

```sh
mix format - --stdin-filename /absolute/path/to/file
```

The unsaved buffer is sent on standard input so the previous on-disk contents
are never formatted by mistake. The working directory is the nearest project
root with `.formatter.exs` or `mix.exs` inside the workspace. Remote and
untitled documents are left unchanged. Failures leave the original buffer
intact and report details in the Extension Console.

This path does not require Expert. The extension does not install Elixir or
Mix; `mix` must already be on your `PATH`.

## Semantic language features

Nova 14 can connect this syntax to
[Expert](https://expert-lsp.org/), the official Elixir language server. Expert
provides semantic completion, diagnostics, hover information, formatting, and
code navigation. A locally testable registry draft is included in the source
repository; the extension itself does not download or run language-server tools.

## Supported files

- Elixir: `.ex`, `.exs`
- HEEx: `.heex`
- EEx: `.eex`

See `THIRD_PARTY_NOTICES.md` for parser versions and licenses.
