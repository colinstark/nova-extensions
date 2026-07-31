# Go for Nova

Tree-sitter language support for Go projects on Nova 14 or newer.

Without a language server the extension provides highlighting, folding,
symbols, comments, indentation, matching pairs, stable core completions, and
workspace-indexed symbols.

Nova 14 can connect the `go` syntax to
[gopls](https://pkg.go.dev/golang.org/x/tools/gopls) for semantic completion,
diagnostics, formatting, hover information, and code navigation. The source
repository includes a local registry draft and pinned manual installation
fallback. This extension does not download or redistribute gopls.

Supported files are `.go`, `go.mod`, `go.work`, and `go.sum`. Go templates are
intentionally deferred.
