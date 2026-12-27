#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cli="$workspace_root/.build/tools/node_modules/.bin/tree-sitter"
config="$workspace_root/.build/tree-sitter-config.json"

if [[ ! -x "$cli" ]]; then
    echo "Tree-sitter CLI is missing. Run scripts/bootstrap-test-tools.sh." >&2
    exit 1
fi

parser_directories=()
for source_directory in "$workspace_root"/.build/parsers/*/source; do
    [[ -d "$source_directory" ]] && parser_directories+=("$source_directory")
done
jq -n --args \
    '{"parser-directories": $ARGS.positional}' \
    -- "${parser_directories[@]}" > "$config"

parser_source() {
    find "$workspace_root/.build/parsers/$1/source" \
        -mindepth 1 -maxdepth 1 -type d -print -quit
}

run_corpus() {
    local parser_name="$1"
    local source_root
    source_root="$(parser_source "$parser_name")"
    if [[ "$parser_name" == "erlang" ]]; then
        jq -n '{
            grammars: [{
                name: "erlang",
                camelcase: "Erlang",
                scope: "source.erlang",
                path: ".",
                "file-types": [
                    "erl", "hrl", "app.src", "app", "escript",
                    "rebar.config", "sys.config", "rel", "vm.args"
                ],
                highlights: "queries/highlights.scm"
            }],
            metadata: {
                version: "0.23.0",
                license: "Apache-2.0",
                description: "Tree-sitter grammar for Erlang"
            },
            bindings: {c: true}
        }' > "$source_root/tree-sitter.json"
    fi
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

assert_heex_sigil_is_not_a_string() {
    local capture
    local capture_lines
    local delimiter_count
    local source_root
    local output
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/syntax/heex_sigil.ex" 2>&1
    )"

    while IFS= read -r capture; do
        capture_lines="$(
            sed -E \
                's/.*start: \(([0-9]+),.*end: \(([0-9]+),.*/\1 \2/' \
                <<< "$capture"
        )"
        if [[ "${capture_lines% *}" != "${capture_lines#* }" ]]; then
            echo "HEEx sigil body was captured as an Elixir string." >&2
            return 1
        fi
    done < <(grep -E 'capture: ([0-9]+ - )?string, start:' <<< "$output")

    for delimiter in '~' 'H'; do
        if ! grep -Fq "text: \`$delimiter\`" <<< "$output"; then
            echo "Missing string capture for HEEx sigil delimiter: $delimiter" >&2
            return 1
        fi
    done

    delimiter_count="$(grep -Fc 'text: `"""`' <<< "$output")"
    if [[ "$delimiter_count" -ne 2 ]]; then
        echo "Expected two string-colored HEEx heredoc delimiters." >&2
        return 1
    fi

    echo "HEEx sigil string-boundary regression passed."
}

assert_heex_expression_boundaries() {
    local output
    local source_root
    source_root="$(parser_source heex)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/heex/highlights.scm" \
            "$workspace_root/fixtures/elixir/lib/demo_web/index.html.heex" 2>&1
    )"

    if grep -E 'capture: .*text: `[\{\}]`' <<< "$output" >/dev/null; then
        echo "HEEx expression braces must retain the bright default foreground." >&2
        return 1
    fi

    for capture in tag.bracket tag.name tag.attribute.name \
        tag.attribute.operator tag.attribute.value; do
        if ! grep -Fq " - $capture," <<< "$output"; then
            echo "Missing HEEx native HTML capture: $capture" >&2
            return 1
        fi
    done

    if ! grep -F ' - keyword,' <<< "$output" |
        grep -Fq 'text: `:if`'; then
        echo "HEEx colon-prefixed attributes must use keyword styling." >&2
        return 1
    fi

    if grep -F 'tag.attribute.name' <<< "$output" |
        grep -Fq 'text: `:if`'; then
        echo "HEEx directives must not also look like ordinary HTML attributes." >&2
        return 1
    fi

    if ! grep -F 'tag.attribute.name' <<< "$output" |
        grep -Fq 'text: `class`'; then
        echo "Ordinary HEEx attributes must retain native HTML styling." >&2
        return 1
    fi

    if ! grep -F 'style.selector.class' <<< "$output" |
        grep -Fq 'text: `"text-sm text-base-content/70"`'; then
        echo "Static HEEx class strings, including quotes, must share CSS class-selector styling." >&2
        return 1
    fi

    if grep -F 'tag.attribute.value' <<< "$output" |
        grep -Fq 'text: `"text-sm text-base-content/70"`'; then
        echo "Static HEEx class lists must not retain generic attribute-value styling." >&2
        return 1
    fi

    if ! grep -E \
        'capture: .*tag\.framework\.name.*text: `message`' \
        <<< "$output" >/dev/null ||
        ! grep -E \
            'capture: .*tag\.framework.*text: `<:`' \
            <<< "$output" >/dev/null; then
        echo "HEEx slot names must use framework styling." >&2
        return 1
    fi

    if grep -Fq ' - jsx.' <<< "$output"; then
        echo "HEEx must not rely on JSX captures absent from Nova's default theme." >&2
        return 1
    fi

    if grep -E \
        'capture: .*tag\.framework.*text: `.*(for item|else|end).*`' \
        <<< "$output" >/dev/null; then
        echo "HEEx directive body was captured as delimiter syntax." >&2
        return 1
    fi

    for delimiter in '<%=' '<%' '%>'; do
        if ! grep -Fq "$delimiter" <<< "$output"; then
            echo "Missing HEEx directive delimiter capture: $delimiter" >&2
            return 1
        fi
    done

    echo "HEEx expression-boundary, directive, and class-list regressions passed."
}

assert_elixir_module_attribute_color() {
    local at_capture
    local name_capture
    local output
    local query
    local source_root
    query="$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm"
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$query" \
            "$workspace_root/fixtures/elixir/lib/demo.ex" 2>&1
    )"

    at_capture="$(grep -F 'identifier.key' <<< "$output" | grep -F 'text: `@`' | head -1)"
    name_capture="$(grep -F 'identifier.key' <<< "$output" | grep -F 'text: `impl`' | head -1)"
    if [[ -z "$at_capture" || -z "$name_capture" ]]; then
        echo "The @impl prefix and name must share identifier.key styling." >&2
        return 1
    fi

    at_capture="$(grep -F 'comment.doc' <<< "$output" | grep -F 'text: `@`' | head -1)"
    name_capture="$(grep -F 'comment.doc' <<< "$output" | grep -F 'text: `moduledoc`' | head -1)"
    if [[ -z "$at_capture" || -z "$name_capture" ]]; then
        echo "The @moduledoc prefix and name must share comment.doc styling." >&2
        return 1
    fi

    for attribute in spec type typep opaque callback macrocallback optional_callbacks; do
        name_capture="$(
            grep -F 'identifier.type' <<< "$output" |
                grep -F "text: \`$attribute\`" |
                head -1
        )"
        if [[ -z "$name_capture" ]]; then
            echo "Type/contract attribute lacks unified type styling: @$attribute" >&2
            return 1
        fi
    done

    if [[ "$(grep -F 'identifier.type' <<< "$output" | grep -Fc 'text: `@`')" -lt 7 ]]; then
        echo "Type/contract attribute prefixes must share identifier.type styling." >&2
        return 1
    fi

    if ! grep -Fq '(#not-has-parent? @_call "unary_operator")' "$query"; then
        echo "Generic function styling must exclude module-attribute calls." >&2
        return 1
    fi

    if grep -E 'capture: .*punctuation\.bracket|capture: .* - bracket,' \
        <<< "$output" >/dev/null; then
        echo "Elixir brackets must retain the bright default foreground." >&2
        return 1
    fi

    echo "Elixir module-attribute, documentation, type-contract, and bright-bracket regressions passed."
}

assert_gettext_is_distinct_from_markup() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/syntax/heex_sigil.ex" 2>&1
    )"

    if ! grep -F 'identifier.decorator' <<< "$output" |
        grep -Fq 'text: `gettext`'; then
        echo "Gettext helpers must use distinct framework-function styling." >&2
        return 1
    fi

    if ! grep -Fq \
        '#not-match? @identifier.function' \
        "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm"; then
        echo "Generic function styling must exclude Gettext helpers." >&2
        return 1
    fi

    echo "Gettext framework-function regression passed."
}

assert_elixir_atoms_are_symbols() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/lib/demo.ex" 2>&1
    )"

    if ! grep -F 'value.symbol' <<< "$output" |
        grep -Fq 'text: `:missing`'; then
        echo "Elixir atoms must use Nova's value.symbol styling." >&2
        return 1
    fi

    if grep -F 'identifier.constant' <<< "$output" |
        grep -Fq 'text: `:missing`'; then
        echo "Elixir atoms must not fall back to constant-identifier styling." >&2
        return 1
    fi

    echo "Elixir atom-symbol regression passed."
}

assert_elixir_struct_literals_are_distinct() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/lib/demo.ex" 2>&1
    )"

    for key in name enabled retries ratio; do
        if ! grep -F 'identifier.key' <<< "$output" |
            grep -Fq "text: \`$key: "; then
            echo "Struct field must use key styling: $key" >&2
            return 1
        fi
    done

    if ! grep -F 'value.null' <<< "$output" | grep -Fq 'text: `nil`' ||
        ! grep -F 'value.boolean' <<< "$output" | grep -Fq 'text: `true`' ||
        ! grep -F 'value.number' <<< "$output" | grep -Fq 'text: `3`' ||
        ! grep -F 'value.number' <<< "$output" | grep -Fq 'text: `1.5`'; then
        echo "Struct defaults must retain precise literal value styling." >&2
        return 1
    fi

    if ! grep -F 'keyword.modifier' <<< "$output" |
        grep -Fq 'text: `defstruct`'; then
        echo "defstruct must use distinct data-declaration styling." >&2
        return 1
    fi

    if grep -F ' - keyword,' <<< "$output" |
        grep -Fq 'text: `defstruct`'; then
        echo "defstruct must not also receive ordinary block-declaration styling." >&2
        return 1
    fi

    echo "Elixir struct-key, literal-value, and data-declaration regressions passed."
}

assert_semantic_literals_are_precise() {
    local elixir_output
    local erlang_output
    local source_root
    local value

    source_root="$(parser_source elixir)"
    elixir_output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/syntax/semantic_values.ex" 2>&1
    )"

    for value in true false; do
        if ! grep -F ' - value.boolean,' <<< "$elixir_output" |
            grep -Fq "text: \`$value\`"; then
            echo "Missing Elixir boolean-value capture for: $value" >&2
            return 1
        fi
    done
    if ! grep -F ' - value.null,' <<< "$elixir_output" |
        grep -Fq 'text: `nil`'; then
        echo "Missing Elixir null-value capture for: nil" >&2
        return 1
    fi

    for value in when case '->' end; do
        if ! grep -F ' - keyword,' <<< "$elixir_output" |
            grep -Fq "text: \`$value\`"; then
            echo "Elixir structural keyword lost keyword styling: $value" >&2
            return 1
        fi
    done

    if ! grep -F ' - value.symbol,' <<< "$elixir_output" |
        grep -Fq 'text: `:ordinary_atom`'; then
        echo "Ordinary Elixir atoms must retain symbol styling." >&2
        return 1
    fi
    for value in true false nil '[]' '[ ]' '[true]'; do
        if grep -F ' - identifier.constant,' <<< "$elixir_output" |
            grep -Fq "text: \`$value\`"; then
            echo "Elixir semantic literal was misclassified as a constant: $value" >&2
            return 1
        fi
    done

    source_root="$(parser_source erlang)"
    erlang_output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Erlang.novaextension/Queries/erlang/highlights.scm" \
            "$workspace_root/fixtures/erlang/syntax/semantic_values.erl" 2>&1
    )"

    for value in true false; do
        if ! grep -F ' - value.boolean,' <<< "$erlang_output" |
            grep -Fq "text: \`$value\`"; then
            echo "Missing Erlang boolean-value capture for: $value" >&2
            return 1
        fi
    done

    for value in when case of '->' end; do
        if ! grep -F ' - keyword,' <<< "$erlang_output" |
            grep -Fq "text: \`$value\`"; then
            echo "Erlang structural keyword lost keyword styling: $value" >&2
            return 1
        fi
    done

    if ! grep -F ' - value.symbol,' <<< "$erlang_output" |
        grep -Fq 'text: `ordinary_atom`'; then
        echo "Ordinary Erlang atoms must retain symbol styling." >&2
        return 1
    fi
    for value in true false; do
        if grep -F ' - value.symbol,' <<< "$erlang_output" |
            grep -Fq "text: \`$value\`"; then
            echo "Erlang boolean still overlaps generic atom styling: $value" >&2
            return 1
        fi
    done
    for value in true false '[]' '[ ]' '[true]'; do
        if grep -F ' - identifier.constant,' <<< "$erlang_output" |
            grep -Fq "text: \`$value\`"; then
            echo "Erlang semantic literal was misclassified as a constant: $value" >&2
            return 1
        fi
    done

    echo "Elixir and Erlang semantic-literal highlighting regressions passed."
}

assert_elixir_pipeline_is_distinct() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/lib/demo.ex" 2>&1
    )"

    if ! grep -F 'keyword.modifier' <<< "$output" |
        grep -Fq 'text: `|>`'; then
        echo "The pipeline operator must use distinct modifier styling." >&2
        return 1
    fi

    if grep -F ' - operator,' <<< "$output" |
        grep -Fq 'text: `|>`'; then
        echo "The pipeline operator must not also receive generic operator styling." >&2
        return 1
    fi

    echo "Elixir pipeline-operator regression passed."
}

assert_elixir_flow_keywords_are_consistent() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/syntax/heex_sigil.ex" 2>&1
    )"

    for keyword in def if do else try catch after end '->'; do
        if ! grep -F ' - keyword,' <<< "$output" |
            grep -Fq "text: \`$keyword\`"; then
            echo "Missing unified flow-keyword styling for: $keyword" >&2
            return 1
        fi
    done

    for form in def if try; do
        if grep -F 'identifier.function' <<< "$output" |
            grep -Fq "text: \`$form\`"; then
            echo "Language form also received generic function styling: $form" >&2
            return 1
        fi
    done

    for call in throw raise reraise super; do
        if ! grep -F 'keyword.modifier' <<< "$output" |
            grep -Fq "text: \`$call\`"; then
            echo "Control-effect invocation lacks modifier styling: $call" >&2
            return 1
        fi

        if grep -F 'identifier.function' <<< "$output" |
            grep -Fq "text: \`$call\`"; then
            echo "Control-effect invocation also received local-function styling: $call" >&2
            return 1
        fi
    done

    echo "Elixir control-flow keyword regression passed."
}

assert_elixir_directives_are_distinct() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/syntax/heex_sigil.ex" 2>&1
    )"

    for directive in alias import require use; do
        if ! grep -F 'keyword.modifier' <<< "$output" |
            grep -Fq "text: \`$directive\`"; then
            echo "Lexical directive lacks modifier styling: $directive" >&2
            return 1
        fi
    done

    for declaration in def; do
        if ! grep -F ' - keyword,' <<< "$output" |
            grep -Fq "text: \`$declaration\`"; then
            echo "Declaration must retain block-keyword styling: $declaration" >&2
            return 1
        fi
    done

    echo "Elixir directive/declaration contrast regression passed."
}

assert_elixir_semantic_boundaries_are_distinct() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/highlights.scm" \
            "$workspace_root/fixtures/elixir/syntax/heex_sigil.ex" 2>&1
    )"

    for boundary in quote receive unquote unquote_splicing; do
        if ! grep -F 'keyword.modifier' <<< "$output" |
            grep -Fq "text: \`$boundary\`"; then
            echo "Semantic boundary lacks modifier styling: $boundary" >&2
            return 1
        fi

        if grep -F ' - keyword,' <<< "$output" |
            grep -Fq "text: \`$boundary\`"; then
            echo "Semantic boundary also received ordinary flow styling: $boundary" >&2
            return 1
        fi
    done

    echo "Elixir semantic-boundary regression passed."
}

assert_heex_injection_resets_sigil_style() {
    local query
    query="$workspace_root/Elixir.novaextension/Queries/elixir/injections.scm"

    if ! grep -Fq '(#set! injection.language "heex")' "$query" ||
        ! grep -Fq '(#set! injection.reset)' "$query"; then
        echo "HEEx injection must reset inherited Elixir sigil styling." >&2
        return 1
    fi

    if sed -n '/injection.language "heex"/,/))/p' "$query" |
        grep -Fq 'injection.combined'; then
        echo "Independent HEEx sigils must not be combined into one parse." >&2
        return 1
    fi

    echo "HEEx injection style-reset regression passed."
}

assert_nova_supported_predicates() {
    local unsupported
    unsupported="$(
        grep -R -n -E '#(any-of|not-any-of|has-parent)\\?' \
            "$workspace_root/Elixir.novaextension/Queries" \
            "$workspace_root/Go.novaextension/Queries" \
            "$workspace_root/Erlang.novaextension/Queries" \
            "$workspace_root/Blood.novaextension/Queries" || true
    )"

    if [[ -n "$unsupported" ]]; then
        echo "Queries contain predicates unsupported by Nova:" >&2
        echo "$unsupported" >&2
        return 1
    fi

    echo "Nova query-predicate compatibility regression passed."
}

assert_erlang_highlights() {
    local output
    local source_root
    source_root="$(parser_source erlang)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Erlang.novaextension/Queries/erlang/highlights.scm" \
            "$workspace_root/fixtures/erlang/src/demo_store.erl" 2>&1
    )"

    for capture_and_text in \
        'identifier.type|demo_store' \
        'identifier.function|start_link' \
        'identifier.type|entry' \
        'identifier.constant|TABLE' \
        'identifier.property|inserted_at' \
        'value.number|0' \
        'string|demo_store.hrl'; do
        capture="${capture_and_text%%|*}"
        expected="${capture_and_text#*|}"
        if ! grep -F " - $capture," <<< "$output" |
            grep -Fq "$expected"; then
            echo "Missing Erlang $capture capture for: $expected" >&2
            return 1
        fi
    done

    echo "Erlang semantic highlighting regression passed."
}

assert_erlang_directive_highlights() {
    local capture
    local directive_hyphens
    local operator_hyphens
    local output
    local query
    local recovery_output
    local source_root
    query="$workspace_root/Erlang.novaextension/Queries/erlang/highlights.scm"
    source_root="$(parser_source erlang)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$query" \
            "$workspace_root/fixtures/erlang/syntax/directive_highlights.erl" 2>&1
    )"

    for capture in \
        module export spec type include define if endif project_metadata; do
        if ! grep -F ' - keyword.modifier,' <<< "$output" |
            grep -Fq "text: \`$capture\`"; then
            echo "Missing unified Erlang directive capture for: $capture" >&2
            return 1
        fi
    done

    directive_hyphens="$(
        grep -F ' - keyword.modifier,' <<< "$output" |
            grep -Fc 'text: `-`'
    )"
    if [[ "$directive_hyphens" -ne 9 ]]; then
        echo "Expected 9 directive-colored Erlang hyphens; found $directive_hyphens." >&2
        return 1
    fi

    operator_hyphens="$(
        grep -F ' - operator,' <<< "$output" |
            grep -Fc 'text: `-`'
    )"
    if [[ "$operator_hyphens" -ne 1 ]]; then
        echo "Expected one arithmetic Erlang minus; found $operator_hyphens." >&2
        return 1
    fi

    for capture_and_text in \
        'identifier.type|geometry' \
        'identifier.function|area' \
        'identifier.function|negative' \
        'value.symbol|rectangle' \
        'value.number|10' \
        'identifier.variable|Result'; do
        capture="${capture_and_text%%|*}"
        expected="${capture_and_text#*|}"
        if ! grep -F " - $capture," <<< "$output" |
            grep -Fq "text: \`$expected\`"; then
            echo "Missing Erlang $capture palette capture for: $expected" >&2
            return 1
        fi
    done

    if [[ "$(grep -F ' - keyword,' <<< "$output" |
        grep -Fc 'text: `if`')" -ne 1 ]]; then
        echo "Expected one control-flow Erlang if keyword." >&2
        return 1
    fi

    recovery_output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$query" \
            "$workspace_root/fixtures/erlang/syntax/directive_recovery.erl" 2>&1
    )"

    for capture in module export; do
        if ! grep -F ' - keyword.modifier,' <<< "$recovery_output" |
            grep -Fq "text: \`$capture\`"; then
            echo "Missing recovered Erlang directive capture for: $capture" >&2
            return 1
        fi

        if grep -F ' - identifier.function,' <<< "$recovery_output" |
            grep -Fq "text: \`$capture\`"; then
            echo "Recovered Erlang directive still overlaps function: $capture" >&2
            return 1
        fi
    done

    if [[ "$(grep -F ' - keyword.modifier,' <<< "$recovery_output" |
        grep -Fc 'text: `-`')" -ne 2 ]]; then
        echo "Expected two recovered Erlang directive-prefix hyphens." >&2
        return 1
    fi

    if grep -Fq '@processing.directive' "$query"; then
        echo "Erlang directive heads still use theme-dependent processing selectors." >&2
        return 1
    fi

    if [[ "$(grep -F ' - operator,' <<< "$recovery_output" |
        grep -Fc 'text: `-`')" -ne 1 ]]; then
        echo "Recovered Erlang directive hyphens still overlap operators." >&2
        return 1
    fi

    if ! grep -F ' - identifier.function,' <<< "$recovery_output" |
        grep -Fq 'text: `helper`'; then
        echo "Non-directive unary Erlang call lost function highlighting." >&2
        return 1
    fi

    echo "Erlang unified directive highlighting regression passed."
}

assert_erlang_control_flow_highlights() {
    local actual_count
    local assertion
    local capture
    local expected_count
    local output
    local remainder
    local source_root
    local token
    source_root="$(parser_source erlang)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Erlang.novaextension/Queries/erlang/highlights.scm" \
            "$workspace_root/fixtures/erlang/syntax/control_flow_highlights.erl" 2>&1
    )"

    for assertion in \
        'keyword~->~13' \
        'operator~->~2' \
        'keyword.modifier~!~1' \
        'keyword.modifier~<-~4' \
        'keyword.modifier~<:-~1' \
        'keyword.modifier~<=~1' \
        'keyword.modifier~<:=~1' \
        'keyword.modifier~||~6' \
        'keyword.modifier~&&~1' \
        'keyword.modifier~receive~1' \
        'keyword.modifier~maybe~1' \
        'keyword.modifier~andalso~1' \
        'keyword.modifier~orelse~1' \
        'operator~=>~1' \
        'operator~:=~2' \
        'operator~::~1' \
        'operator~?=~1'; do
        capture="${assertion%%~*}"
        remainder="${assertion#*~}"
        expected_count="${remainder##*~}"
        token="${remainder%~*}"
        actual_count="$(grep -F " - $capture," <<< "$output" |
            grep -Fc "text: \`$token\`")"
        if [[ "$actual_count" -ne "$expected_count" ]]; then
            echo "Expected $expected_count Erlang $capture captures for $token; found $actual_count." >&2
            return 1
        fi
    done

    for token in '!' '<-' '<:-' '<=' '<:=' '||' '&&'; do
        if grep -F ' - operator,' <<< "$output" |
            grep -Fq "text: \`$token\`"; then
            echo "Erlang control boundary still overlaps operator: $token" >&2
            return 1
        fi
    done

    for token in begin case if try fun of when catch after else end; do
        if ! grep -F ' - keyword,' <<< "$output" |
            grep -Fq "text: \`$token\`"; then
            echo "Missing structural Erlang keyword capture for: $token" >&2
            return 1
        fi
    done

    for token in receive maybe; do
        if grep -F ' - keyword,' <<< "$output" |
            grep -Fq "text: \`$token\`"; then
            echo "Erlang semantic boundary still overlaps keyword: $token" >&2
            return 1
        fi
    done

    echo "Erlang control-flow highlighting regression passed."
}

assert_erlang_ignored_variable_highlights() {
    local output
    local source_root
    source_root="$(parser_source erlang)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Erlang.novaextension/Queries/erlang/highlights.scm" \
            "$workspace_root/fixtures/erlang/syntax/ignored_variables.erl" 2>&1
    )"

    if [[ "$(grep -F ' - comment.unused,' <<< "$output" |
        grep -Fc 'text: `_`')" -ne 5 ]]; then
        echo "Expected five muted anonymous Erlang variables." >&2
        return 1
    fi

    if [[ "$(grep -F ' - comment.unused,' <<< "$output" |
        grep -Fc 'text: `_Expected`')" -ne 1 ]]; then
        echo "Expected one muted named ignored Erlang variable." >&2
        return 1
    fi

    for token in _ _Expected; do
        if grep -F ' - identifier.variable,' <<< "$output" |
            grep -Fq "text: \`$token\`"; then
            echo "Ignored Erlang variable still overlaps the generic variable selector: $token" >&2
            return 1
        fi
    done

    for token in Person Who; do
        if ! grep -F ' - identifier.variable,' <<< "$output" |
            grep -Fq "text: \`$token\`"; then
            echo "Ordinary Erlang variable lost normal highlighting: $token" >&2
            return 1
        fi
    done

    echo "Erlang ignored-variable highlighting regression passed."
}

assert_heex_elixir_injection_boundaries() {
    local query
    query="$workspace_root/Elixir.novaextension/Queries/heex/injections.scm"

    if ! grep -Fq '((expression) @injection.content' "$query"; then
        echo "HEEx brace expressions must inject both braces into Elixir." >&2
        return 1
    fi

    if grep -Fq '((expression (expression_value) @injection.content)' "$query"; then
        echo "HEEx expressions must not leave closing braces at an injection boundary." >&2
        return 1
    fi

    if [[ "$(grep -Fc '(#set! injection.reset)' "$query")" -lt 3 ]]; then
        echo "Every HEEx-to-Elixir injection form must reset inherited styling." >&2
        return 1
    fi

    echo "HEEx-to-Elixir injection-boundary regression passed."
}

assert_heex_folds() {
    local heex_output
    local heex_source
    local sigil_output
    local sigil_source
    heex_source="$(parser_source heex)"
    sigil_source="$(parser_source elixir)"

    sigil_output="$(
        cd "$sigil_source"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/folds.scm" \
            "$workspace_root/fixtures/elixir/syntax/heex_sigil.ex" 2>&1
    )"
    if ! grep -Fq 'text: `H`' <<< "$sigil_output" ||
        [[ "$(grep -Fc 'text: `"""`' <<< "$sigil_output")" -ne 2 ]]; then
        echo "HEEx sigil fold boundaries are missing." >&2
        return 1
    fi

    heex_output="$(
        cd "$heex_source"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/heex/folds.scm" \
            "$workspace_root/fixtures/elixir/lib/demo_web/index.html.heex" 2>&1
    )"
    for boundary in '<h1>' '<.button' '<:message>'; do
        if ! grep -Fq "$boundary" <<< "$heex_output"; then
            echo "Missing HEEx fold boundary: $boundary" >&2
            return 1
        fi
    done

    echo "HEEx sigil, tag, component, and slot fold regressions passed."
}

assert_elixir_exunit_symbols() {
    local output
    local source_root
    source_root="$(parser_source elixir)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Elixir.novaextension/Queries/elixir/symbols.scm" \
            "$workspace_root/fixtures/elixir/syntax/symbols.exs" 2>&1
    )"

    for symbol in formatting 'keeps the caret stable'; do
        if [[ "$(grep -F ' - name' <<< "$output" | grep -Fc "text: \`$symbol\`")" -ne 1 ]]; then
            echo "Elixir ExUnit symbol must be captured once: $symbol" >&2
            return 1
        fi
    done

    echo "Elixir ExUnit symbol regression passed."
}

for parser_name in elixir heex embedded-template go gomod gowork gosum erlang blood; do
    run_corpus "$parser_name"
done

run_queries elixir Elixir.novaextension/Queries/elixir fixtures/elixir/lib/demo.ex
run_queries elixir Elixir.novaextension/Queries/elixir fixtures/elixir/syntax/heex_sigil.ex
run_queries heex Elixir.novaextension/Queries/heex fixtures/elixir/lib/demo_web/index.html.heex
run_queries embedded-template Elixir.novaextension/Queries/eex fixtures/elixir/lib/demo_web/email.eex
run_queries go Go.novaextension/Queries/go fixtures/go/cmd/demo/main.go
run_queries gomod Go.novaextension/Queries/gomod fixtures/go/go.mod
run_queries gowork Go.novaextension/Queries/gowork fixtures/go/go.work
run_queries gosum Go.novaextension/Queries/gosum fixtures/go/go.sum
run_queries erlang Erlang.novaextension/Queries/erlang fixtures/erlang/src/demo_store.erl
run_queries erlang Erlang.novaextension/Queries/erlang fixtures/erlang/rebar.config
run_queries erlang Erlang.novaextension/Queries/erlang fixtures/erlang/bin/demo.escript
run_queries erlang Erlang.novaextension/Queries/erlang-vm-args fixtures/erlang/vm.args
run_queries blood Blood.novaextension/Queries/blood fixtures/blood/main.blood
run_queries blood Blood.novaextension/Queries/blood fixtures/blood/package.blood

assert_go_symbols_are_unique() {
    local output
    local source_root
    local duplicates
    source_root="$(parser_source go)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Go.novaextension/Queries/go/symbols.scm" \
            "$workspace_root/fixtures/go/syntax/symbols.go" 2>&1
    )"

    # A struct or interface that matches both its specific rule and a generic
    # type_spec rule is listed twice in Nova's symbol list and Go to Symbol.
    duplicates="$(
        grep -F '0 - name' <<< "$output" |
            sed 's/.*text: //' |
            sort | uniq -d
    )"
    if [[ -n "$duplicates" ]]; then
        echo "Go symbols must be captured once each; duplicated: $duplicates" >&2
        return 1
    fi

    for symbol in Greeter ConsoleGreeter Handler Registry IDs Count Chan Ptr \
        Alias GroupedStruct GroupedNamed Greet Builtins Version Global; do
        if ! grep -F '0 - name' <<< "$output" |
            grep -Fq "text: \`$symbol\`"; then
            echo "Go symbol query missed: $symbol" >&2
            return 1
        fi
    done

    echo "Go symbol uniqueness and type-alias regressions passed."
}

assert_go_builtins_are_distinct() {
    local output
    local source_root
    source_root="$(parser_source go)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" \
            "$workspace_root/Go.novaextension/Queries/go/highlights.scm" \
            "$workspace_root/fixtures/go/syntax/symbols.go" 2>&1
    )"

    for builtin in len cap append make max; do
        if ! grep -F 'identifier.core' <<< "$output" |
            grep -Fq "text: \`$builtin\`"; then
            echo "Go builtin must use core styling: $builtin" >&2
            return 1
        fi
        # Overlapping captures are resolved inconsistently, so the general
        # call rule must exclude builtins outright.
        if grep -F 'identifier.function,' <<< "$output" |
            grep -Fq "text: \`$builtin\`"; then
            echo "Go builtin must not also receive function styling: $builtin" >&2
            return 1
        fi
    done

    if ! grep -F 'identifier.function,' <<< "$output" |
        grep -Fq 'text: `Builtins`'; then
        echo "Ordinary Go calls must still receive function styling." >&2
        return 1
    fi

    echo "Go builtin-versus-call highlighting regression passed."
}

assert_blood_queries() {
    local capture_and_text
    local fixture="$workspace_root/fixtures/blood/main.blood"
    local output
    local queries="$workspace_root/Blood.novaextension/Queries/blood"
    local source_root
    local symbol
    source_root="$(parser_source blood)"
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" "$queries/highlights.scm" "$fixture" 2>&1
    )"

    for capture_and_text in \
        'identifier.function.declare|moved' \
        'identifier.type.declare|Point' \
        'identifier.type|TooBig' \
        'identifier.method|write_out' \
        'identifier.method|retain' \
        'identifier.constant|LIMIT' \
        'identifier.variable|$name' \
        'string.escape|$$' \
        'value.null|None'; do
        if ! grep -F " - ${capture_and_text%%|*}," <<< "$output" |
            grep -Fq "text: \`${capture_and_text#*|}\`"; then
            echo "Missing Blood capture: $capture_and_text" >&2
            return 1
        fi
    done

    # `biggest<T: …>` and `biggest<u64>(…)`: brackets, not comparisons.
    if grep -F ' - operator,' <<< "$output" | grep -Fq 'text: `<`'; then
        echo "Blood type-argument brackets must not be styled as operators." >&2
        return 1
    fi

    # Dotted names (`fn Point.moved`) must be listed once, by their last part.
    output="$(
        cd "$source_root"
        "$cli" query --config-path "$config" "$queries/symbols.scm" "$fixture" 2>&1
    )"
    for symbol in 'namespace demo' LIMIT Percent Point Shape Greeter Friendly \
        moved biggest '"services"'; do
        if [[ "$(grep -F ' - name,' <<< "$output" | grep -Fc "text: \`$symbol\`")" -ne 1 ]]; then
            echo "Blood symbol must be captured once: $symbol" >&2
            return 1
        fi
    done

    echo "Blood highlighting and symbol regressions passed."
}

assert_blood_queries
assert_heex_sigil_is_not_a_string
assert_heex_expression_boundaries
assert_elixir_module_attribute_color
assert_gettext_is_distinct_from_markup
assert_elixir_atoms_are_symbols
assert_elixir_struct_literals_are_distinct
assert_semantic_literals_are_precise
assert_elixir_pipeline_is_distinct
assert_elixir_flow_keywords_are_consistent
assert_elixir_directives_are_distinct
assert_elixir_semantic_boundaries_are_distinct
assert_heex_injection_resets_sigil_style
assert_heex_elixir_injection_boundaries
assert_heex_folds
assert_elixir_exunit_symbols
assert_nova_supported_predicates
assert_erlang_highlights
assert_erlang_directive_highlights
assert_erlang_control_flow_highlights
assert_erlang_ignored_variable_highlights
assert_go_symbols_are_unique
assert_go_builtins_are_distinct

echo "Parser corpus and query tests passed."
