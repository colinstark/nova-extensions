# Go for Nova

Tree-sitter language support for Go projects on Nova 14 or newer.

Without a language server the extension provides highlighting, folding,
symbols, comments, indentation, matching pairs, predeclared identifiers,
workspace-indexed symbols, and contextual APIs for commonly used Go standard
library packages. Third-party package catalogs are deliberately left to gopls
because package versions and import aliases are project-specific.

Nova 14 can connect the `go` syntax to
[gopls](https://pkg.go.dev/golang.org/x/tools/gopls) for semantic completion,
diagnostics, formatting, hover information, and code navigation. The source
repository includes a local registry draft and pinned manual installation
fallback. This extension does not download or redistribute gopls.

Supported files are `.go`, `go.mod`, `go.work`, and `go.sum`. Go templates are
intentionally deferred.
