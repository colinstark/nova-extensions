# Elixir format-on-save design

Status: approved for implementation

## Context

The Elixir extension currently has no runtime process. Nova 14 supplies semantic
formatting through the separately managed Expert language server, but the
extension does not automatically format documents when they are saved.

Format-on-save should use the project's native `mix format` command. It must not
depend on Expert or ElixirLS, and it must preserve syntax-only operation when no
language server is enabled.

## User experience

Format-on-save is disabled by default. A global boolean preference enables it
for all workspaces. A workspace preference provides three choices:

- inherit the global preference;
- enable formatting in this workspace;
- disable formatting in this workspace.

The feature applies to local `.ex`, `.exs`, `.heex`, and `.eex` documents.
Remote and untitled documents are left unchanged.

## Architecture

The extension gains a small plain-JavaScript main script and the process
entitlement. It does not create a `LanguageClient`, manage a language server, or
request network or filesystem-write access.

When a supported editor is about to save, the runtime captures its complete
buffer and invokes:

```sh
mix format - --stdin-filename /absolute/path/to/file
```

The command runs through `/usr/bin/env` with a direct argument array rather
than a shell. The unsaved buffer is written to standard input and formatted
output is read from standard output. On success, changed output replaces the
buffer atomically before Nova completes the pending save.

Passing the buffer over standard input avoids formatting the previous on-disk
contents. Supplying the real filename lets Mix and `.formatter.exs` choose the
correct formatter or plugin for Elixir, HEEx, and EEx files.

## Project-root resolution

Starting at the document's directory, the runtime searches upward within the
workspace. It uses the nearest directory containing `.formatter.exs`, falling
back to the nearest directory containing `mix.exs`, and finally to the
workspace root. This supports ordinary Mix projects, nested applications, and
umbrella-style layouts while preventing unrelated parent projects from
affecting a workspace.

The selected directory becomes the process working directory so Mix reads the
intended formatter configuration and project-local version managers can select
the appropriate Elixir and Erlang versions.

## Concurrency and failure handling

Only one formatter invocation may run for an editor. A newer save terminates
an older invocation. Before applying output, the runtime compares the editor's
current contents with the captured input; if they differ, it discards the stale
result rather than overwriting newer edits.

The formatter uses a timeout shorter than Nova's guaranteed save-hook window.
If Mix is missing, times out, exits unsuccessfully, produces unusable output,
or Nova rejects the edit, the original document saves unchanged. Details go to
the Extension Console. The user receives one concise warning, with identical
failures suppressed until formatting succeeds.

No temporary files are created. File paths are never interpolated into shell
commands.

## Validation

Automated checks cover:

- manifest activation, preferences, main script, and process entitlement;
- global preference and workspace override precedence;
- all four supported syntaxes;
- ordinary, nested, and umbrella project-root selection;
- safe argument construction for paths containing spaces and punctuation;
- success, unchanged output, process failure, timeout, stale buffers, and
  overlapping saves;
- the existing parser, syntax, fixture, registry, packaging, and validation
  suites.

Nova 14 acceptance covers all preference states and file types, custom
`.formatter.exs` options and plugins, cursor and selection preservation,
missing Mix, formatter errors, nested projects, and behavior with Expert both
disabled and enabled.

The repository validator will permit the narrowly scoped Elixir and Go
format-on-save runtimes (process + readonly filesystem). Erlang remains
runtime-free and entitlement-free. Go uses the same preference, concurrency,
and failure model with the toolchain `gofmt` on standard input for local `.go`
files only.

## Out of scope

- Bundling or installing Elixir, Mix, Expert, or formatter plugins.
- Replacing Nova 14's Expert registry integration.
- Formatting remote or untitled documents.
- Running project-wide formatting when a single document is saved.
