---
name: nova-extension-development
description: Build, update, review, test, or publish Panic Nova 14 extensions in this repository. Use for Nova manifests, syntax XML, Tree-sitter parsers and queries, completion definitions, language-server registries, packaging, parser upgrades, and local Nova acceptance work. Always use this skill for changes under a `.novaextension` directory or `registry/`.
compatibility: macOS with Nova 14, Xcode command-line tools, curl, jq, and Python 3
---

# Nova extension development

Develop Nova extensions from the repository's local sources of truth. The
references here intentionally capture the project-specific parts of Nova's
documentation so routine work does not require browsing.

## Start here

1. Read the root `AGENTS.md`.
2. Read `config/parsers.json` and the target extension manifest.
3. Select only the references needed:
   - Extension structure or manifests: `references/extension-anatomy.md`
   - Tree-sitter compilation or upgrades: `references/tree-sitter.md`
   - Highlight, fold, symbol, injection, or completion work:
     `references/queries-and-completions.md`
   - Expert, gopls, or registry work: `references/nova14-registry.md`
   - Tests, packaging, or releases: `references/testing-and-release.md`
4. Inspect the closest existing syntax/query before editing.

## Workflow

### Language definition changes

1. Keep syntax names lowercase and preserve LSP-compatible names where interoperability requires it.
2. Update the syntax XML, then its queries and fixtures together.
3. Use Nova capture names rather than copying captures from another editor.
4. Keep completion sets namespaced (`elixir.*`, `go.*`, `erlang.*`, or `blood.*`) and exclude strings and comments from general providers.
5. Run `scripts/validate.sh`.
6. Complete the relevant manual cases in `docs/LOCAL_ACCEPTANCE.md`.

### Parser changes

1. Never edit a parser version without also updating its immutable archive URL, SHA-256, upstream notice, and changelog.
2. Run `scripts/check-versions.sh` to inspect upstream; it reports only.
3. Update `config/parsers.json` deliberately.
4. Run `scripts/build-parsers.sh`.
5. Confirm upstream corpus tests where the source repository supplies them.
6. Run all validation and local Nova fixtures before accepting the upgrade.

### Registry changes

1. Keep drafts in `registry/Definitions`.
2. Build `registry/registry.json` with `scripts/build-registry.sh`.
3. Add that file through Nova Settings → Tools → Registries → Add → From a Local File.
4. Test discovery/install, launch, disable, restart, and offline behavior.
5. Do not submit a registry change or redistribute a server binary without explicit user permission.

## Quality bar

- Syntax-only mode remains useful when a language server is absent.
- Parser binaries are universal, ad-hoc signed, and linked to `SyntaxKit`.
- Every supported syntax has detection and representative fixtures.
- Extension entitlements are absent unless runtime code truly needs them.
- README claims match behavior observed in Nova 14.
- No script in this repository publishes, commits, or creates pull requests.

## Before handoff

Run the validator, inspect the actual changed files, and review against the
original request and `AGENTS.md`. Report automated results separately from
manual Nova checks that still require human interaction.
