#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Fixture: Elixir"
(
    cd "$workspace_root/fixtures/elixir"
    mix compile --warnings-as-errors
)

echo "Fixture: Go"
(
    cd "$workspace_root/fixtures/go"
    go test ./...
)

echo "Language fixture tests passed."
