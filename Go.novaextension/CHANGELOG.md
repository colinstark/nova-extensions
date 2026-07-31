# Changelog

## Unreleased

- Add optional format on save with the toolchain `gofmt` (disabled by default;
  global preference plus per-workspace inherit/enable/disable override).
- Add extensive contextual offline completions for commonly used Go standard
  library packages.
- Replace the extension icon.

## 0.1.0

- Add Tree-sitter definitions for Go, go.mod, go.work, and go.sum.
- Add highlighting, folding, symbols, and core fallback completions.
- Target Nova 14's registry-based language-server workflow.
