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

echo "Fixture: Erlang"
erlang_output="$workspace_root/.build/fixtures/erlang"
mkdir -p "$erlang_output"
erlc -Werror \
    -I "$workspace_root/fixtures/erlang/include" \
    -o "$erlang_output" \
    "$workspace_root"/fixtures/erlang/src/*.erl

echo "Fixture: Blood"
(
    cd "$workspace_root/fixtures/blood"
    blood check
    blood test
)

echo "Language fixture tests passed."
