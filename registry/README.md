# Local Nova 14 registry drafts

Build the local registry:

```sh
scripts/build-registry.sh
```

Then open Nova Settings → Tools → Registries → Add → From a Local File and
select `registry/registry.json`. Set the registry refresh interval to Never
during acceptance testing.

## Status

- Expert v0.1.8 uses official `darwin_arm64` and `darwin_amd64` release assets.
- gopls v0.23.0 intentionally uses a `pkg:golang` candidate definition. Nova's
  public registry currently contains no Go package example. This entry is a
  local capability probe, not a publication-ready claim.

If Nova 14 rejects the managed gopls package, install the pinned version:

```sh
go install golang.org/x/tools/gopls@v0.23.0
```

Then add gopls as a Custom Language Server for the `go` syntax with command
`gopls` and no arguments. Do not redistribute a locally built gopls binary.
