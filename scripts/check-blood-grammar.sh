#!/bin/bash
# Parse Blood's own source with the pinned grammar and list files that fail.
# Usage: scripts/check-blood-grammar.sh [TAG]   (default: installed version)
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cli="$workspace_root/.build/tools/node_modules/.bin/tree-sitter"
grammar_parent="$workspace_root/.build/parsers/blood/source"

if [[ ! -x "$cli" || ! -d "$grammar_parent" ]]; then
    echo "Run scripts/bootstrap-test-tools.sh and scripts/build-parsers.sh first." >&2
    exit 1
fi

tag="${1:-v$(blood --version | awk '{print $2}')}"
source_root="$workspace_root/.build/blood-source/$tag"
if [[ ! -d "$source_root" ]]; then
    echo "Fetching Blood $tag"
    mkdir -p "$(dirname "$source_root")"
    partial="$(mktemp -d "$source_root.XXXXXX")"
    git -c advice.detachedHead=false clone --quiet --depth 1 \
        --filter=blob:none --sparse --branch "$tag" \
        https://github.com/anomalyco/blood.git "$partial"
    git -C "$partial" sparse-checkout set std compiler/syntax examples
    mv "$partial" "$source_root"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
find "$source_root" -name '*.blood' > "$work/files"
jq -n --arg path "$grammar_parent" '{"parser-directories": [$path]}' \
    > "$work/config.json"

# --rebuild: the CLI caches parsers by name and age, so it could otherwise
# test the previous pin. It exits non-zero when any file fails to parse.
status=0
(
    cd "$(find "$grammar_parent" -mindepth 1 -maxdepth 1 -type d -print -quit)"
    "$cli" parse --rebuild --quiet --stat --config-path "$work/config.json" \
        --paths "$work/files"
) > "$work/output" 2>&1 || status=$?

if ! grep -q '^Total parses:' "$work/output"; then
    cat "$work/output" >&2
    exit 1
fi

echo "Blood $tag, parsed with the pinned grammar:"
grep -E 'ERROR|MISSING' "$work/output" | sed "s|$source_root/||" || true
grep '^Total parses:' "$work/output"
exit "$status"
