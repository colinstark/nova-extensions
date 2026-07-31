#!/bin/bash
set -euo pipefail

workspace_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
python3 "$workspace_root/scripts/build-registry.py"
echo "Add registry/registry.json in Nova Settings → Tools → Registries."
