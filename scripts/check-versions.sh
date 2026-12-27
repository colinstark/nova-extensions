#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Print one field from a GitHub API response. A 404 means there is nothing to
# compare with; anything else, such as a rate limit, is a failed lookup.
latest_upstream() {
    local response
    local status
    response="$(curl --location --silent --write-out '\n%{http_code}' \
        "https://api.github.com/repos/$1")" || true
    status="${response##*$'\n'}"
    case "$status" in
        200) jq -r "$2" <<< "${response%$'\n'*}" ;;
        404) echo "no tagged release" ;;
        403 | 429) echo "lookup failed (GitHub rate limit; retry later)" ;;
        *) echo "lookup failed (HTTP $status)" ;;
    esac
}

printf '%-20s %-42s %s\n' "PARSER" "PINNED" "LATEST UPSTREAM"
while IFS=$'\t' read -r parser_name parser_version source_url; do
    repository="${source_url#https://github.com/}"
    # A commit pin has no release to compare with; use the newest commit.
    if [[ "$parser_version" =~ ^[0-9a-f]{40}$ ]]; then
        latest="$(latest_upstream "$repository/commits?per_page=1" '.[0].sha')"
    else
        latest="$(latest_upstream "$repository/releases/latest" '.tag_name')"
    fi
    [[ "$latest" == "$parser_version" ]] && latest="up to date"
    printf '%-20s %-42s %s\n' "$parser_name" "$parser_version" "$latest"
done < <(
    jq -r '.parsers[] | [.name, .version, .source] | @tsv' \
        "$workspace_root/config/parsers.json"
)

echo
echo "This command is report-only. It does not update files."
