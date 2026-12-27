#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
lock_file="$workspace_root/config/parsers.json"
build_root="$workspace_root/.build/parsers"
tree_sitter_cli="$workspace_root/.build/tools/node_modules/.bin/tree-sitter"
nova_app_path="${NOVA_APP_PATH:-/Applications/Nova.app}"
syntaxkit_path="$nova_app_path/Contents/Frameworks"

for command_name in curl jq shasum tar clang lipo codesign; do
    command -v "$command_name" >/dev/null || {
        echo "Missing required command: $command_name" >&2
        exit 1
    }
done

if [[ ! -d "$syntaxkit_path/SyntaxKit.framework" ]]; then
    echo "SyntaxKit not found under $nova_app_path" >&2
    exit 1
fi

mkdir -p "$build_root"

while IFS=$'\t' read -r parser_name parser_version archive_url expected_sha language_name destinations grammar_path; do
    parser_build="$build_root/$parser_name"
    archive_file="$parser_build/source.tar.gz"
    source_parent="$parser_build/source"
    output_parent="$parser_build/output"

    echo "Building $parser_name ($parser_version)"
    mkdir -p "$parser_build" "$output_parent"

    if [[ ! -f "$archive_file" ]]; then
        curl --fail --location --silent --show-error "$archive_url" --output "$archive_file"
    fi

    actual_sha="$(shasum -a 256 "$archive_file" | awk '{print $1}')"
    if [[ "$actual_sha" != "$expected_sha" ]]; then
        echo "Checksum mismatch for $parser_name" >&2
        echo "Expected: $expected_sha" >&2
        echo "Actual:   $actual_sha" >&2
        exit 1
    fi

    if [[ ! -d "$source_parent" ]]; then
        if [[ -n "$grammar_path" ]]; then
            # The grammar is a folder in a larger repository. Extract only that
            # folder, laid out like a standalone grammar repository.
            grammar_root="$source_parent/tree-sitter-$parser_name"
            slashes="${grammar_path//[^\/]/}"
            mkdir -p "$grammar_root"
            tar -xzf "$archive_file" -C "$grammar_root" \
                --strip-components "$((${#slashes} + 2))" "*/$grammar_path/*"
        else
            mkdir -p "$source_parent"
            tar -xzf "$archive_file" -C "$source_parent"
        fi
    fi

    source_root="$(find "$source_parent" -mindepth 1 -maxdepth 1 -type d -print -quit)"
    parser_source="$source_root/src/parser.c"
    if [[ -n "$grammar_path" && ! -f "$parser_source" ]]; then
        if [[ ! -x "$tree_sitter_cli" ]]; then
            echo "$parser_name must be generated. Run scripts/bootstrap-test-tools.sh first." >&2
            exit 1
        fi
        (cd "$source_root" && "$tree_sitter_cli" generate --abi 15)
    fi
    if [[ ! -f "$parser_source" ]]; then
        echo "Generated parser missing: $parser_source" >&2
        exit 1
    fi

    slices=()
    for architecture in arm64 x86_64; do
        arch_parent="$output_parent/$architecture"
        mkdir -p "$arch_parent"
        objects=()

        clang -c -O2 -fPIC -std=c11 -arch "$architecture" \
            -I"$source_root/src" "$parser_source" \
            -o "$arch_parent/parser.o"
        objects+=("$arch_parent/parser.o")

        linker=(clang)
        if [[ -f "$source_root/src/scanner.c" ]]; then
            clang -c -O2 -fPIC -std=c11 -arch "$architecture" \
                -I"$source_root/src" "$source_root/src/scanner.c" \
                -o "$arch_parent/scanner.o"
            objects+=("$arch_parent/scanner.o")
        elif [[ -f "$source_root/src/scanner.cc" ]]; then
            clang++ -c -O2 -fPIC -std=c++17 -arch "$architecture" \
                -I"$source_root/src" "$source_root/src/scanner.cc" \
                -o "$arch_parent/scanner.o"
            objects+=("$arch_parent/scanner.o")
            linker=(clang++)
        fi

        slice="$arch_parent/libtree-sitter-$language_name.dylib"
        "${linker[@]}" -dynamiclib -arch "$architecture" "${objects[@]}" \
            -F"$syntaxkit_path" -framework SyntaxKit \
            -Wl,-rpath,@loader_path/../Frameworks \
            -o "$slice"
        slices+=("$slice")
    done

    universal="$output_parent/libtree-sitter-$language_name.dylib"
    lipo -create "${slices[@]}" -output "$universal"
    codesign --force --sign - "$universal"

    IFS=',' read -ra destination_list <<< "$destinations"
    for relative_destination in "${destination_list[@]}"; do
        destination="$workspace_root/$relative_destination"
        mkdir -p "$destination"
        cp "$universal" "$destination/"
    done
done < <(
    jq -r '.parsers[] | [
        .name,
        .version,
        .archive,
        .sha256,
        .language,
        (.destinations | join(",")),
        (.grammar_path // "")
    ] | @tsv' "$lock_file"
)

echo "Parser build complete."
