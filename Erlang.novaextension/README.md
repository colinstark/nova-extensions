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
references, and navigation. Install it from Nova's own registry under
Settings → Tools, then enable it under Settings → Languages. A locally testable
registry draft is included in the source repository; the extension itself does
not download or run tools.

No PATH setup is needed. Nova launches managed language servers with a
login-shell `PATH` plus its own `Tools/bin`, so ELP reaches the `erl` and
`escript` it shells out to for the OTP root — even though Nova itself runs with
a bare `PATH`.

### Where hover works, and where it will not

ELP answers hover only for a **parseable module inside an application's source
directory**. Outside that it returns nothing, with no error and no visible
difference in the editor:

- A file whose module does not parse. One bad form is enough; the whole module
  is then unavailable to every semantic feature.
- A loose `.erl` file outside the app's source dirs — a scratch file, an
  example, or anything the project model never scans.

Diagnostics are the trap here. They come from a syntax pass that needs neither
a project nor a parseable module, so a file can light up with errors while
hover stays silent. **Working diagnostics do not prove ELP loaded your
project.** Hover a call in a module under `src/` to check that.

### Diagnostics that list unrelated warnings

Hovering one error can produce a long column of `Show` rows for warnings
elsewhere in the file. ELP attaches the module's entire compiler-warning set to
*every* diagnostic as LSP `relatedInformation`, identical on each one — a
module with 86 diagnostics carries 86 copies of the same list. Nova renders
that payload faithfully. It is upstream ELP behaviour, not an extension bug.

## Supported files

- Erlang source and headers: `.erl`, `.hrl`
- Escript programs: `.escript`
- OTP application and release terms: `.app.src`, `.rel`
- Project and runtime configuration: `rebar.config`, `sys.config`, `vm.args`

See `THIRD_PARTY_NOTICES.md` for parser versions and licenses.
