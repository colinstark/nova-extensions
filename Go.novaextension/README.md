# Go for Nova

Tree-sitter language support for Go projects on Nova 14 or newer.

Without a language server the extension provides highlighting, folding,
symbols, comments, indentation, matching pairs, predeclared identifiers,
workspace-indexed symbols, contextual APIs for commonly used Go standard
library packages, and optional format on save via `gofmt`. Third-party package
catalogs are deliberately left to gopls because package versions and import
aliases are project-specific.

## Format on save

Format on save is **disabled by default**. Enable it in Extension Preferences,
or override it per workspace (inherit / enable / disable).

When enabled, saving a local `.go` file runs the `gofmt` that ships with the Go
toolchain (resolved on `PATH` via `/usr/bin/env gofmt`). The unsaved buffer is
sent on standard input and the formatted result replaces the buffer before the
save completes. Remote and untitled documents are left unchanged. Failures leave
the original buffer intact and report details in the Extension Console.

This path does not require gopls. The extension does not install Go; `gofmt`
must already be available from your Go installation.

## Semantic language features

Nova 14 can connect the `go` syntax to
[gopls](https://pkg.go.dev/golang.org/x/tools/gopls) for semantic completion,
diagnostics, formatting, hover information, and code navigation. The source
repository includes a local registry draft and pinned manual installation
fallback. This extension does not download or redistribute gopls.

Supported files are `.go`, `go.mod`, `go.work`, and `go.sum`. Format on save
applies only to `.go` sources. Go templates are intentionally deferred.
