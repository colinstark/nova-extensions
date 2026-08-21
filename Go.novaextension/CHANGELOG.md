# Changelog

## Unreleased

- Keep fallback completions to keywords, predeclared identifiers, declarations,
  and indexed local symbols; package APIs remain gopls's responsibility.
- Probe `go` before reporting gopls ready.
- Keep the clips while omitting the `clips` library category, which Nova 14.1's
  native validator rejects even for its bundled Clips template. Make the
  WaitGroup clip safe under Go 1.21 loop-variable semantics.

- Remove `scripts/install-gopls-for-nova.sh`. Nova launches language servers
  with a login-shell PATH plus its own `Tools/bin`, so gopls reaches `go`
  without help; the script's copies in `~/.local/bin` and `Tools/bin` were not
  merely redundant but actively harmful, because that PATH puts user
  directories ahead of `Tools/bin` and the copies shadowed everything else.
- Restore the `pkg:golang` gopls package as an explicit local-registry
  capability probe. Nova 14.1 still rejects the source type with `This version
  does not support the package type "golang"`, so Homebrew, mise, and
  `go install` remain the documented fallbacks resolved from PATH.
- Document installing gopls with mise, Homebrew, or `go install`, and that no
  PATH setup follows.
- Stop the activation warning telling users to run the deleted script. It now
  offers the three normal install routes and explains the `pkg:golang` probe's
  expected Nova 14.1 failure.
- Test at Cursor for `Fuzz*` uses `-fuzz` (with `-fuzztime 10s`) instead of
  seed-only `-run`.
- Terminate in-flight `gofmt` processes on dispose and when a tab closes.
- Benchmark clip uses `for i := 0; i < b.N; i++` so it compiles on Go 1.21–1.23
  (the floor already required by `-fullpath`), not only Go 1.24+ `b.Loop()`.
- Pass `GOFLAGS`, `GOWORK`, `GO111MODULE`, and related vars through to spawned
  tools when Nova's environment carries them.
- Treat only mode-executable files as gopls during readiness checks.

## 0.2.0

- Do not offer an ordinary helper as a test target. `testFunctionAtOffset`
  matched any function whose name merely started with `Test`, so a helper such
  as `TestingHelper` was handed to `go test -run`. `TestMain` is skipped too:
  `-run ^TestMain$` quietly runs the whole suite instead of one test.
- Invalidate only the main-package scans a changed `.go` file can affect.
  Format on save rewrites the file on every save, and the watcher cleared every
  cached module each time, so unrelated modules paid for a fresh recursive walk
  on Nova's synchronous task path.
- Only suppress the "gopls not found" warning once it has actually been shown.
  The flag was written before the notification was delivered, so a failed
  delivery silenced the warning permanently.
- Document that `go test -fullpath` requires Go 1.21 or newer; older toolchains
  reject the whole command.
- Drop a redundant `go.work` lookup that ran on every task resolve and whose
  result nothing read.

- Add a Go task assistant (build, run, test, vet, generate, mod tidy, mod
  download) and command-palette actions (test at cursor/package/module, vet
  module, mod tidy, open go.mod).
- Resolve the main package for the Run task instead of assuming `go run .`.
  The module root is usually not `package main` — the binary lives in
  `cmd/<name>` — so `go run .` failed outright with "no Go files in <root>" on
  the most common Go layout. Run now targets the package holding the active
  file, or a lone binary, and is not offered at all when no main package can be
  identified.
- Do not build before running: `go run` compiles the package itself, so
  `buildBeforeRunning` only paid for the same work twice.
- Refuse a second concurrent launch of the same palette command, and terminate
  running command processes when the extension deactivates.
- Add Go clips: table-driven tests, subtests, benchmarks, error handling,
  constructors, interfaces, context timeouts, and HTTP handlers.
- Add issue matchers for compiler and vet diagnostics and for test failures, so
  `file.go:line:col: message` output becomes clickable Issues. Matchers handle
  the `./` prefix on root-package paths and the `vet:` prefix.
- Run `go test` with `-fullpath`. Without it a subpackage failure is reported
  as a bare `sub_test.go:7`, relative to the package rather than the task's
  working directory, so the Issue pointed at the wrong file.
- Warn once on activate when gopls is missing. Hover and go-to-definition need
  gopls, and without this the loss is silent because highlighting, symbols, and
  offline completions keep working. Discovery checks GOBIN, GOPATH/bin,
  `~/go/bin`, Homebrew, `/usr/local/go/bin`, mise/asdf shims, and Nova Tools,
  then falls back to asking `go env`. The `go env GOBIN GOPATH` reply is read
  positionally: an unset GOBIN — the default — prints a blank first line, and
  collapsing it shifted GOPATH into GOBIN's slot, so the fallback probed
  `$GOPATH/gopls` and never the real `$GOPATH/bin/gopls`.
- Correct the advice that pointing Nova at an absolute gopls path "bypasses
  PATH entirely". It does not: gopls shells out to `go`, so on a PATH with no
  toolchain it starts, loads zero workspace folders, and logs "go command
  required, not found" rather than failing outright. The install script's
  launchd `PATH` now includes the mise and asdf shim directories, without
  which the script left gopls installed and still unable to reach `go` on a
  machine whose only toolchain is version-managed. A PATH-setting wrapper is
  documented as the alternative for anyone unwilling to change the PATH every
  GUI app inherits.
- Add `scripts/install-gopls-for-nova.sh`, which installs gopls, copies it
  where Nova's GUI process can see it, and extends the launchd PATH. It
  redirects the install to `$GOPATH/bin` when GOBIN points inside a
  version-manager toolchain, so gopls survives Go upgrades.
- Anchor focused test runs as `-run ^Name$`, so `TestFoo` no longer also runs
  `TestFooBar`; benchmarks use `-bench` plus `-run ^$`.
- Activate on `go.mod`/`go.work` documents and on workspaces containing
  `go.mod`, not only on `.go` files.

- Fix format on save never finding `gofmt`. Nova's GUI environment is
  `/usr/bin:/bin:/usr/sbin:/sbin`, where no Go toolchain installs, so saving
  reported "gofmt was not found" on otherwise healthy machines. Spawns now use
  an explicit PATH (`Scripts/env.js`) covering `/usr/local/go/bin`, `~/go/bin`,
  Homebrew, and the mise/asdf shims, and carry `HOME`, `GOROOT`, and `GOPATH`
  through to the spawned process.
- Replace only the region a format actually changed, instead of the whole
  document: the caret keeps its place, and an undone format no longer discards
  the entire buffer in one step.
- Release each editor's save listener when its tab closes, along with the
  tab-close listener itself — otherwise closing tabs traded one retained
  listener per editor for another.
- Cache the main-package scan per module root. The scan recurses the module and
  reads a file per directory, and Nova's task provider is synchronous, so
  repeating it for every task-list build and every task run stalled the UI on a
  large module. Only the scan is cached; which main package Run targets is
  still recomputed from the active editor each time. A `**/*.go` watcher drops
  the cache as soon as a file is added, removed, or has its `package` clause
  edited, so a newly created `cmd/<name>` is offered immediately; the TTL
  remains as a backstop for builds without `nova.fs.watch`.
- Fix every struct and interface appearing twice in the symbol list and Go to
  Symbol: an unconstrained `type_spec` rule matched them a second time on top
  of their own struct/interface rules.
- List type aliases (`type Alias = Other`) as symbols. They parse as
  `type_alias`, not `type_spec`, so they were missing entirely.
- Stop builtin calls such as `len` and `append` being captured as both
  `identifier.core` and `identifier.function`; the general call rule now
  excludes them outright rather than relying on capture precedence.
- Add Go symbol and highlighting regression tests, the first automated query
  coverage this extension has had.
- Add optional format on save with the toolchain `gofmt` (enabled by default;
  global preference plus per-workspace inherit/enable/disable override).
- Add extensive contextual offline completions for commonly used Go standard
  library packages.
- Replace the extension icon.

## 0.1.0

- Add Tree-sitter definitions for Go, go.mod, go.work, and go.sum.
- Add highlighting, folding, symbols, and core fallback completions.
- Target Nova 14's registry-based language-server workflow.
