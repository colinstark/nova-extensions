# gopls pkg:golang capability probe

## Context and decision

The local Nova registry should show the installation model gopls would use if
Nova supported Go packages. We will therefore associate the gopls language
server with a `pkg:golang/golang.org/x/tools/gopls@v0.23.0` package and expose
the `golang:gopls` binary mapping.

This is intentionally a capability probe rather than a compatibility claim.
Nova 14.1 rejects `pkg:golang` with `This version does not support the package
type "golang"`, and upstream gopls releases do not attach ready-made binaries
that could use Nova's GitHub or generic download sources. The repository will
not build, host, copy, or redistribute gopls binaries.

## Fallback and acceptance

Users on Nova 14.1 install gopls with Homebrew, mise, or the Go toolchain's
`go install` command. Nova launches language servers with a login-shell PATH,
so the registry's unchanged `gopls` command resolves a normal manual install
without a wrapper, Custom Language Server, or launchd modification. The Go
extension's readiness warning and documentation present those commands when
gopls is missing.

Acceptance has two paths. First, the local registry must build and show gopls
as a managed tool; Nova 14.1's rejected install must leave no partial package
or stray binary. Second, after manual installation and a full Nova restart,
Settings → Languages → Go → gopls must report the correct Location and gopls
must provide completion, hover, diagnostics, formatting, and navigation.
