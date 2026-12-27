# Blood for Nova

Tree-sitter language support and focused fallback completions for
[Blood](https://blood-lang.org) on Nova 14 or newer.

## Included without a language server

- Tree-sitter highlighting, folding, and document symbols for `.blood` files,
  including `package.blood` and `workspace.blood`
- Comments, indentation, and matching pairs
- Completions for keywords, built-in types, declarations, and local symbols

## Semantic language features

The Blood compiler includes its own language server, `blood lsp`. It adds
diagnostics, hover, go to definition, symbols, and folding. As of Blood 0.0.23
it has no completion, rename, find references, or formatting, so completions
come from this extension.

1. Install Blood in any normal way, for example `mise use -g blood`.
2. Add the registry from the source repository under Settings → Tools →
   Registries, then enable Blood under Settings → Languages.
3. Fully quit and reopen Nova.

Nova runs the `blood` it finds on your shell's `PATH`, so the server matches the
compiler you build with. The extension does not download or run a server.

If hover does not work, look at **Location** in Settings → Languages → Blood →
Blood. `not found` means `blood` is not on the `PATH` Nova searches. If it shows
a path, read the Extension Console for the reason the server stopped. This
extension warns once if `blood` is missing or `blood --version` fails.

## Known limits

- Open the folder that contains `package.blood` or `workspace.blood` as the Nova
  project. If it is in a subfolder of the open project, `blood lsp` runs but
  gives no hover, navigation, or diagnostics.
- Blood is pre-alpha and its syntax still changes. This extension pins one
  version of the official grammar, so newer syntax may highlight incorrectly
  until the pin is updated.
- `"""` block strings are highlighted as one string, including any `${…}` inside
  them, because the grammar does not split them up.
- Blood has no formatter, so there is no format on save.

See `THIRD_PARTY_NOTICES.md` for the parser version and license.
