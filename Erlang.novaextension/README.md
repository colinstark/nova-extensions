# Erlang for Nova

Tree-sitter language support and rich offline completions for Erlang and OTP on
Nova 14 or newer.

## Included without a language server

- Complete Tree-sitter highlighting, folding, and document symbols
- Comments, indentation, matching pairs, and workspace-indexed symbols
- Erlang forms, attributes, predefined macros, built-in types, and BIFs
- Contextual completions for core OTP modules including `ets` and `dets`
- Behaviour scaffolds for `gen_server`, `gen_statem`, `supervisor`, and
  `application`

## Semantic language features

Nova 14 can connect the `erlang` syntax to
[ELP](https://whatsapp.github.io/erlang-language-platform/). ELP adds
project-aware completion, diagnostics, hover information, formatting,
references, and navigation. A locally testable registry draft is included in
the source repository; the extension itself does not download or run tools.

## Supported files

- Erlang source and headers: `.erl`, `.hrl`
- Escript programs: `.escript`
- OTP application and release terms: `.app.src`, `.rel`
- Project and runtime configuration: `rebar.config`, `sys.config`, `vm.args`

See `THIRD_PARTY_NOTICES.md` for parser versions and licenses.
