#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tool_root="$workspace_root/.build/tools"

mkdir -p "$tool_root"
npm install --prefix "$tool_root" tree-sitter-cli@0.25.10

echo "Installed Tree-sitter CLI 0.25.10 under .build/tools."
