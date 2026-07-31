# Nova 14 tool registries

Nova 14 separates language definitions from language-server installation and
configuration. Registries can be added from a local JSON file, GitHub release,
or archive URL.

Drafts live under `registry/Definitions`; `scripts/build-registry.sh` compiles
the ignored `registry/registry.json` for local testing.

Language-server definitions specify an ID, visible name, syntax names, optional
package, command array, and root markers. Syntax names must match the extension.

Expert and ELP have official macOS release assets. ELP publishes separate
archives by architecture and build-time OTP version. gopls does not attach
binaries to its GitHub releases. The current local gopls definition is deliberately a
`pkg:golang` capability probe because Nova's public registry has no Go package
source example. If Nova rejects it, install the pinned gopls version with
`go install` and configure it as a Custom Language Server. Do not add
extension-managed downloads or redistribute the locally built binary.
