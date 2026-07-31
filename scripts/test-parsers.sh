#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cli="$workspace_root/.build/tools/node_modules/.bin/tree-sitter"
config="$workspace_root/.build/tree-sitter-config.json"

if [[ ! -x "$cli" ]]; then
    echo "Tree-sitter CLI is missing. Run scripts/bootstrap-test-tools.sh." >&2
    exit 1
fi

printf '{"parser-directories":[]}\n' > "$config"

parser_source() {
    find "$workspace_root/.build/parsers/$1/source" \
        -mindepth 1 -maxdepth 1 -type d -print -quit
}

run_corpus() {
    local parser_name="$1"
    local source_root
    source_root="$(parser_source "$parser_name")"
    if [[ -d "$source_root/test/corpus" ]]; then
        echo "Corpus: $parser_name"
        (cd "$source_root" && "$cli" test --config-path "$config")
    fi
}

run_queries() {
    local parser_name="$1"
    local query_directory="$2"
    local fixture="$3"
    local source_root
    source_root="$(parser_source "$parser_name")"

    for query in "$workspace_root/$query_directory"/*.scm; do
        echo "Query: ${query#"$workspace_root/"}"
        (
            cd "$source_root"
            "$cli" query --quiet --config-path "$config" \
                "$query" "$workspace_root/$fixture"
        )
    done
}

for parser_name in elixir heex embedded-template go gomod gowork gosum; do
    run_corpus "$parser_name"
done

run_queries elixir Elixir.novaextension/Queries/elixir fixtures/elixir/lib/demo.ex
run_queries heex Elixir.novaextension/Queries/heex fixtures/elixir/lib/demo_web/index.html.heex
run_queries embedded-template Elixir.novaextension/Queries/eex fixtures/elixir/lib/demo_web/email.eex
run_queries go Go.novaextension/Queries/go fixtures/go/cmd/demo/main.go
run_queries gomod Go.novaextension/Queries/gomod fixtures/go/go.mod
run_queries gowork Go.novaextension/Queries/gowork fixtures/go/go.work
run_queries gosum Go.novaextension/Queries/gosum fixtures/go/go.sum

echo "Parser corpus and query tests passed."
