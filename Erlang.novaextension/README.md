# Erlang for Nova

Tree-sitter language support and focused fallback completions for Erlang and OTP on
Nova 14 or newer.

## Included without a language server

- Complete Tree-sitter highlighting, folding, and document symbols
- Comments, indentation, matching pairs, and workspace-indexed symbols
- Erlang forms, attributes, predefined macros, built-in types, and BIFs
- Stable BIF, type, attribute, macro, declaration, and local-symbol completions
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

Nova launches managed language servers with a login-shell `PATH` plus its own
`Tools/bin`, so ELP reaches the `erl` and `escript` it shells out to for the OTP
root — even though Nova itself runs with a bare `PATH`.

### When ELP does not start at all

Nova reports the binary it actually resolved in Settings → Languages → Erlang →
ELP, under **Location**. Check that first:

- `Location: not found`, package installed — the command is not resolvable on
  the PATH Nova searches. A **dangling symlink** earlier on that PATH causes
  this and hides from `command -v`, which reports "not found" for a broken link
  instead of naming it. Use `ls -l` on every hit for `elp`.
- `Location` shows a path, but nothing runs — the server started and died. Read
  the Extension Console for the exit reason before changing any setting; it is
  the only place it appears.

Nova starts servers with an empty working directory, so cwd is `/`, which is
read-only on macOS. ELP is **not** affected — verified by running `elp server`
from `/`, where it stays up, because it never writes relative to cwd. Expert
does not survive that, so do not carry an Expert workaround over to ELP without
checking whether it applies.

This extension logs where it found ELP to the Extension Console on activation,
and warns once if it finds none.

### ELP starts but reports `No such file or directory (os error 2)`

ELP shells out to the build tool to load a project, so a working `elp` binary
proves nothing about whether it can read your code. For a rebar3 project it runs:

```
rebar3 as test version
```

With no `rebar3` on `PATH` that spawn fails with `ENOENT`, and ELP surfaces the
raw Rust error — which names neither `rebar3` nor ELP and reads like a broken
ELP install:

```
No such file or directory (os error 2)
```

Install rebar3 (`brew install rebar3`, or `mise use -g erlang-rebar3`), then
**fully quit and reopen Nova**. That second step is not optional: ELP caches the
failed project load, so installing rebar3 while Nova is running appears to
change nothing and sends you looking for a different cause.

To confirm from a shell, without involving Nova:

```sh
elp lint --project /path/to/project
# missing rebar3 → No such file or directory (os error 2)
# working        → No diagnostics reported (or real diagnostics)
```

This extension warns once when the workspace has a `rebar.config` but no rebar3
is on `PATH`.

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
