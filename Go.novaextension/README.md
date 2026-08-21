# Go for Nova

Tree-sitter language support for Go projects on Nova 14 or newer.

Without a language server the extension provides highlighting, folding,
symbols, comments, indentation, matching pairs, predeclared identifiers,
workspace-indexed symbols, common declarations, Go tasks and commands, and
optional format on save via `gofmt`. Package APIs are deliberately left to
gopls because versions and import aliases are project-specific.

## Format on save

Format on save is **enabled by default**. Disable it in Extension Preferences,
or override it per workspace (inherit / enable / disable).

When enabled, saving a local `.go` file runs the `gofmt` that ships with the Go
toolchain. The unsaved buffer is sent on standard input and only the region that
actually changed is rewritten, so the caret keeps its place and a single undo
does not discard the whole file. Remote and untitled documents are left
unchanged. Failures leave the original buffer intact and report details in the
Extension Console.

This path does not require gopls. The extension does not install Go; `gofmt`
must already be available from your Go installation.

### Finding gofmt

Nova is a GUI application, so processes it spawns inherit
`/usr/bin:/bin:/usr/sbin:/sbin` — where no Go toolchain installs. `gofmt` is
therefore looked up with an extended `PATH` covering `/usr/local/go/bin` (the
official package installer), `~/go/bin`, `/opt/homebrew/bin`, `/usr/local/bin`,
the mise and asdf shims, `~/.local/bin`, and Nova's own `Tools/bin`.

If `gofmt` still is not found, put it on one of those paths or symlink it into
`~/Library/Application Support/Nova/Tools/bin`.

## Tasks and commands

When the workspace (or open document) is inside a Go module (`go.mod`), the
extension contributes tasks and command-palette actions. These use the `go` on
your `PATH`, resolved the same way as `gofmt` above. They do **not** require
gopls.

Each task resolves its module when you run it, not when the task list was
built, so in a `go.work` workspace a task always runs against the module you
currently have open.

### Tasks (sidebar / task picker)

| Task | What it runs |
|---|---|
| **Go** → Build | `go build ./...` |
| **Go** → Run | `go run` on the resolved main package |
| **Go Test** | `go test -fullpath ./...` |
| **Go Vet** | `go vet ./...` |
| **Go Generate** | `go generate ./...` |
| **Go Mod Tidy** | `go mod tidy` |
| **Go Mod Download** | `go mod download` |

Build, run, vet, and test tasks attach issue matchers, so compiler and vet
diagnostics and test failures become clickable Issues.

`go test` always runs with `-fullpath`. Without it a failure in a subpackage is
reported as a bare `sub_test.go:7`, relative to the package rather than the
task's working directory, and the Issue would point at the wrong file or none
at all.

**This requires Go 1.21 or newer.** Older toolchains do not know the flag and
reject the whole command with *flag provided but not defined: -fullpath*, so
the Go Test task and the test commands will fail immediately. Highlighting,
symbols, completions, and format on save are unaffected.

**Run** does not assume `go run .`. Most modules keep their binary in
`cmd/<name>` and have no `package main` at the root, where `go run .` fails
with *no Go files in …*. The extension scans the module for main packages and
targets the one containing the file you have open, or the only one if there is
just a single binary. When a module has no main package — or several, with your
cursor in none of them — the Run action is not offered rather than offered
broken. Build is always available.

## Clips

The extension ships Go clips for the forms that are tedious to type correctly:
table-driven tests (`tt`), subtests (`trun`), benchmarks (`bench`), error
handling (`iferr`, `iferrw`, `ac`), constructors (`stc`), interfaces (`iface`),
methods (`meth`), context timeouts (`ctxt`), `sync.WaitGroup` fan-out (`gowg`),
HTTP handlers (`hf`), and type switches (`tsw`). Find them in the Clips
sidebar under **Go**, or type a trigger and press Tab.

### Commands (Command Palette / Extensions menu)

Search for **Go:** in the command palette:

- **Test at Cursor** — runs the `Test`, `Benchmark`, `Fuzz`, or `Example`
  function at or above the cursor. Names are anchored (`^Name$`) so `TestFoo`
  does not also run `TestFooBar`. Benchmarks use `-bench` and suppress ordinary
  tests with `-run ^$`. Fuzz targets use `-fuzz` (not seed-only `-run`) and are
  capped at `-fuzztime 10s` because palette commands have no stop button.
- **Test Package** / **Test Module**
- **Vet Module** / **Mod Tidy**
- **Open go.mod**

Focused tests need a saved on-disk file. Long-running work is nicer from the
**Tasks** UI, which gives a stoppable report; palette commands stream to the
Extension Console and finish with a single notification.

## Semantic language features

Nova 14 can connect the `go` syntax to
[gopls](https://pkg.go.dev/golang.org/x/tools/gopls) for semantic completion,
diagnostics, hover information, and code navigation. **Without gopls there is
no hover and no go-to-definition** — highlighting, folding, symbols, and this
extension's offline completions still work, so the loss is easy to miss. The
extension therefore checks for gopls once on activation and warns if it cannot
find one.

Install gopls once, by whichever route you already use:

```sh
mise use -g go:golang.org/x/tools/gopls@latest   # or
brew install gopls                                # or
go install golang.org/x/tools/gopls@latest
```

Then enable gopls for `go` under Settings → Languages. Nova runs with a bare
`PATH` itself, but it launches language servers with a login-shell `PATH` plus
its own `Tools/bin`, so a gopls installed by any of the above is found without
launchd changes or an install script.

Two checks when nothing happens, in order:

1. **Is it enabled?** `go` ships disabled for gopls in Nova's language-server
   settings, so a correctly installed gopls still does nothing until you turn
   it on under Settings → Languages.
2. **What did Nova resolve?** Settings → Languages → Go → gopls reports the
   binary it found under **Location**. `not found` means the command is not on
   the PATH Nova searches — and a **dangling symlink** earlier on that PATH
   causes exactly that while hiding from `command -v`, which reports "not
   found" for a broken link rather than naming it. Use `ls -l`.

If `Location` shows a path and gopls still does nothing, it started and died —
read the Extension Console for the reason. Nova launches servers with an empty
working directory (cwd `/`, read-only on macOS), which is fatal to a server that
writes relative to cwd. gopls keeps its state in `GOCACHE`/`TMPDIR` rather than
cwd, so it should be unaffected, but the console is what settles it.

### Nova Tools capability probe and manual installation

The local registry lists gopls in Nova's Tools UI as an experimental
`pkg:golang` capability probe. This models the intended managed-install flow,
but Nova 14.1 cannot complete it for two independent reasons:

- gopls attaches **no binaries** to its GitHub releases, so there is nothing
  for `pkg:github` or `pkg:generic` to download.
- Nova 14.1 rejects the source type that would build it from source:
  `This version does not support the package type "golang"`.

If the Tools UI reports `This version does not support the package type
"golang"`, install gopls with one of the commands above, fully quit and reopen
Nova, and enable it under Settings → Languages → Go. The registry command is
still `gopls`, so Nova finds the manual install through its login-shell PATH.
Confirm the resolved executable under **Location**.

This extension does not download or redistribute gopls.

Supported files are `.go`, `go.mod`, `go.work`, and `go.sum`. Format on save
applies only to `.go` sources. Go templates are intentionally deferred.
