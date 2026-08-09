#!/bin/sh
# Start Expert from a writable working directory.
#
# Nova launches every language server with no working directory, so the process
# inherits Nova's own cwd — `/`, which is the read-only sealed system volume on
# macOS. Expert writes relative to cwd during Application.start and dies with
#
#     {badmatch,{error,erofs}}   lib/expert/application.ex
#
# before answering a single request, leaving no log and no process. That is
# indistinguishable from never having been launched, which is what makes it so
# expensive to diagnose.
#
# This is a workaround, not a fix. It is not configurable away: the registry
# schema has no working-directory key, and an extension-launched LanguageClient
# receives `/` as well (both verified). The real fix belongs upstream in Expert.
# ELP is unaffected — it never writes relative to cwd — so do not copy this
# pattern to it.
#
# Install by putting this on PATH ahead of Nova's Tools/bin, as `expert`:
#
#     cp Elixir.novaextension/bin/expert-launcher.sh ~/.local/bin/expert
#     chmod +x ~/.local/bin/expert
#
# Use `cp`, never `ln -s` onto an existing `expert` — copying onto a symlink
# writes through it and destroys whatever it points at, which is exactly how
# one Nova-managed install got overwritten during this bug hunt.
set -u

PACKAGE="$HOME/Library/Application Support/Nova/Tools/packages/expert"
RECEIPT="$PACKAGE/nova-receipt.json"

# Prefer the binary name Nova recorded, so this keeps working when an upgrade
# ships a differently named asset. Hardcoding expert_darwin_arm64 would fail
# silently and look exactly like the bug this script exists to work around.
REAL=""
if [ -r "$RECEIPT" ]; then
    name=$(sed -n 's/.*"expert"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' \
        "$RECEIPT" | head -1)
    if [ -n "$name" ] && [ -x "$PACKAGE/$name" ]; then
        REAL="$PACKAGE/$name"
    fi
fi

# Receipt missing or unparseable: fall back to whatever executable the package
# directory actually holds.
if [ -z "$REAL" ]; then
    for candidate in "$PACKAGE"/expert_darwin_* "$PACKAGE"/expert; do
        if [ -x "$candidate" ]; then
            REAL="$candidate"
            break
        fi
    done
fi

if [ -z "$REAL" ]; then
    echo "expert-launcher: no Expert binary under $PACKAGE." >&2
    echo "Install the Expert package in Nova Settings -> Tools." >&2
    exit 127
fi

# Expert re-execs `expert` by name from PATH. Drop this script's own directory
# so that re-exec reaches the real binary instead of looping back through here.
self_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PATH=$(printf '%s' "$PATH" | tr ':' '\n' | grep -vxF "$self_dir" | paste -sd: -)
export PATH

# EXPERT_CWD lets a caller that knows the project root put .expert/expert.log
# back beside the code. Without it, logs land in the cache directory below —
# worth knowing, because the README's "tail .expert/expert.log" then looks at
# a file that never updates.
workdir="${EXPERT_CWD:-$HOME/Library/Caches/expert-lsp}"
mkdir -p "$workdir" 2>/dev/null || workdir="${TMPDIR:-/tmp}"
cd "$workdir" || cd "${TMPDIR:-/tmp}" || exit 1

exec "$REAL" "$@"
