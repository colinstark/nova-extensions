#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
dist_path="$workspace_root/dist"

"$workspace_root/scripts/validate.sh"
"$workspace_root/scripts/test-parsers.sh"
"$workspace_root/scripts/test-fixtures.sh"
mkdir -p "$dist_path"

for bundle_name in Elixir.novaextension Go.novaextension Erlang.novaextension \
    Blood.novaextension; do
    archive="$dist_path/$bundle_name.zip"
    temporary_archive="$(mktemp "$dist_path/.${bundle_name}.XXXXXX.zip")"
    ditto -c -k --norsrc --keepParent \
        "$workspace_root/$bundle_name" \
        "$temporary_archive"
    mv "$temporary_archive" "$archive"
done

echo "Local packages written to $dist_path"
