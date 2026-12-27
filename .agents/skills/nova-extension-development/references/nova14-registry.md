# Nova 14 tool registries

Nova 14 separates language definitions from language-server installation and
configuration. Registries can be added from a local JSON file, GitHub release,
or archive URL.

Drafts live under `registry/Definitions`; `scripts/build-registry.sh` compiles
the ignored `registry/registry.json` for local testing.

Language-server definitions specify an ID, visible name, syntax names, optional
package, command array, and root markers. Syntax names must match the extension.

Blood's server is its compiler (`blood lsp`), so its definition has no package
and uses the `blood` on Nova's login-shell PATH.

Expert and ELP have official macOS release assets. ELP publishes separate
archives by architecture and build-time OTP version. gopls does not attach
binaries to its GitHub releases. The current local gopls definition is
deliberately a `pkg:golang` capability probe because Nova's public registry has
no Go package source example. Nova 14.1 rejects it, so install gopls with
Homebrew, mise, or `go install`; the same registry language-server definition
then resolves it from Nova's login-shell PATH. Do not add extension-managed
downloads or redistribute the locally built binary.
