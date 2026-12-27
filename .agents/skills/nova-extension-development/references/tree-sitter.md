# Tree-sitter in Nova 14

Nova loads third-party parsers from
`Syntaxes/libtree-sitter-LANGUAGE.dylib`. The filename,
`<tree-sitter language="LANGUAGE">`, and exported C function
`tree_sitter_LANGUAGE()` must agree.

Compile generated `src/parser.c` and any external scanner with both `arm64` and
`x86_64` slices, the parser's `src/` include path, Nova's `SyntaxKit`
framework, runpath `@loader_path/../Frameworks`, and ad-hoc code signing.

Use `scripts/build-parsers.sh`. It downloads sources into ignored `.build/`,
verifies SHA-256, compiles each architecture, combines with `lipo`, signs, and
copies only the dylib into the bundle. For a parser with `grammar_path`, it
extracts just that folder and generates `parser.c` with the pinned Tree-sitter
CLI, so run `scripts/bootstrap-test-tools.sh` first.

`config/parsers.json` is the lockfile. Prefer tags; otherwise use an immutable
commit. For upgrades, inspect node changes, update checksum and notices, run
upstream corpus tests, rebuild, and test every Nova query and fixture.
