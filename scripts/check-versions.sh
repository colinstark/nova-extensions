#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

printf '%-20s %-42s %s\n' "PARSER" "PINNED" "LATEST UPSTREAM"
while IFS=$'\t' read -r parser_name parser_version source_url; do
    repository="${source_url#https://github.com/}"
    # A commit pin has no release to compare with; use the newest commit.
    if [[ "$parser_version" =~ ^[0-9a-f]{40}$ ]]; then
        latest="$(
            curl --fail --location --silent --show-error \
                "https://api.github.com/repos/$repository/commits?per_page=1" |
                jq -r '.[0].sha'
        )" || latest="lookup failed"
        [[ "$latest" == "$parser_version" ]] && latest="up to date"
    elif response="$(
        curl --fail --location --silent --show-error \
            "https://api.github.com/repos/$repository/releases/latest" \
            2>/dev/null
    )"; then
        latest="$(jq -r '.tag_name // "no tagged release"' <<< "$response")"
    else
        latest="no tagged release"
    fi
    printf '%-20s %-42s %s\n' "$parser_name" "$parser_version" "$latest"
done < <(
    jq -r '.parsers[] | [.name, .version, .source] | @tsv' \
        "$workspace_root/config/parsers.json"
)

echo
echo "This command is report-only. It does not update files."
