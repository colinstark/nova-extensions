#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python3 "$workspace_root/scripts/validate.py"

nova_cli="${NOVA_CLI:-/Applications/Nova.app/Contents/SharedSupport/nova}"
if [[ -x "$nova_cli" ]]; then
    "$nova_cli" extension validate "$workspace_root/Elixir.novaextension"
    "$nova_cli" extension validate "$workspace_root/Go.novaextension"
    "$nova_cli" extension validate "$workspace_root/Erlang.novaextension"
    "$nova_cli" extension validate "$workspace_root/Blood.novaextension"
else
    echo "Nova CLI not found; skipped Nova's native extension validator." >&2
fi
