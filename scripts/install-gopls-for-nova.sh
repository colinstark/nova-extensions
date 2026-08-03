#!/bin/bash
# Install gopls for Nova 14 and fix the GUI PATH problem that leaves hover,
# go-to-definition, and diagnostics dead while Tree-sitter still supplies
# local symbols.
#
# Safe to re-run. Does not open a PR, commit, or publish.
set -euo pipefail

VERSION="${GOPLS_VERSION:-v0.23.0}"

LOCAL_BIN="${HOME}/.local/bin"
BREW_BIN="/opt/homebrew/bin"
MISE_SHIMS="${HOME}/.local/share/mise/shims"
NOVA_TOOLS_BIN="${HOME}/Library/Application Support/Nova/Tools/bin"

# Search PATH used to locate the Go toolchain when this script is run from a
# GUI-spawned shell with a minimal environment.
export PATH="${LOCAL_BIN}:${MISE_SHIMS}:${HOME}/.asdf/shims:${BREW_BIN}:/usr/local/bin:/usr/local/go/bin:${PATH}"

if ! command -v go >/dev/null 2>&1; then
  echo "error: no Go toolchain on PATH." >&2
  echo "  Install Go (e.g. mise use -g go@latest, or https://go.dev/dl/)." >&2
  exit 1
fi

echo "==> Go $(go version | awk '{print $3}')"

# `go install` writes to GOBIN when set, otherwise GOPATH/bin. Version managers
# often point GOBIN inside their own toolchain directory, which Nova cannot see
# and which is wiped when the Go version changes — so ask rather than assume.
GOBIN="$(go env GOBIN)"
GOPATH="$(go env GOPATH)"
INSTALL_DIR="${GOBIN:-${GOPATH}/bin}"

# A version-manager-owned GOBIN disappears on the next toolchain upgrade.
case "$INSTALL_DIR" in
  *"/mise/installs/"* | *"/.asdf/installs/"*)
    echo "==> GOBIN points inside a managed toolchain (${INSTALL_DIR})."
    echo "    Installing to ${GOPATH}/bin instead so gopls survives Go upgrades."
    INSTALL_DIR="${GOPATH}/bin"
    export GOBIN="$INSTALL_DIR"
    ;;
esac

mkdir -p "$INSTALL_DIR" "$LOCAL_BIN" "$NOVA_TOOLS_BIN"

if [[ -x "${INSTALL_DIR}/gopls" && "${GOPLS_FORCE_INSTALL:-}" != "1" ]]; then
  echo "==> Found existing gopls at ${INSTALL_DIR}/gopls"
  echo "    (set GOPLS_FORCE_INSTALL=1 to reinstall ${VERSION})"
else
  echo "==> Installing gopls ${VERSION} (this compiles from source; give it a minute)"
  GOBIN="$INSTALL_DIR" go install "golang.org/x/tools/gopls@${VERSION}"
fi

if [[ ! -x "${INSTALL_DIR}/gopls" ]]; then
  echo "error: gopls was not produced at ${INSTALL_DIR}/gopls" >&2
  exit 1
fi

# Copy, don't symlink, into the GUI-visible locations: Nova resolves Tools/bin
# entries directly and a link into a version-manager tree breaks on upgrade.
cp -f "${INSTALL_DIR}/gopls" "${LOCAL_BIN}/gopls"
chmod +x "${LOCAL_BIN}/gopls"
cp -f "${INSTALL_DIR}/gopls" "${NOVA_TOOLS_BIN}/gopls"
chmod +x "${NOVA_TOOLS_BIN}/gopls"
echo "==> Installed to ${LOCAL_BIN}/gopls and Nova Tools/bin"

echo "==> gopls $("${LOCAL_BIN}/gopls" version 2>/dev/null | head -1 || echo "(version check failed)")"

# launchctl setenv PATH applies to every GUI app launched afterwards, so this
# EXTENDS whatever is already set rather than replacing it. Overwriting it
# would silently strip entries other tools installed.
#
# The version-manager shim directories belong in this PATH even though a shim
# must never be COPIED into a GUI-visible location (see install-expert-for-nova
# .sh). The two are different problems: a copied shim is severed from the
# manager that gives it meaning, whereas a shim reached through its own
# directory still resolves normally, because it symlinks to an absolute mise or
# asdf path. Leaving the shims out is what made this script insufficient on a
# machine whose only Go toolchain is version-managed: gopls would be installed
# and on PATH, and would still fail with "go command required, not found".
dedupe_path() {
  awk -v RS=: -v ORS= '
    $0 != "" && !seen[$0]++ { printf "%s%s", (n++ ? ":" : ""), $0 }
  '
}

if command -v launchctl >/dev/null 2>&1; then
  EXISTING_GUI_PATH="$(launchctl getenv PATH 2>/dev/null || true)"
  GUI_PATH="$(
    printf '%s' \
      "${LOCAL_BIN}:${INSTALL_DIR}:${EXISTING_GUI_PATH:+${EXISTING_GUI_PATH}:}${MISE_SHIMS}:${HOME}/.asdf/shims:${BREW_BIN}:/usr/local/bin:/usr/local/go/bin:/usr/bin:/bin:/usr/sbin:/sbin" \
      | dedupe_path
  )"
  launchctl setenv PATH "$GUI_PATH" || true
  echo "==> Extended launchctl PATH for GUI apps (restart Nova to apply)"
  echo "    PATH=${GUI_PATH}"
  if [[ -n "$EXISTING_GUI_PATH" ]]; then
    echo "    previous: ${EXISTING_GUI_PATH}"
  fi
  echo "    undo with: launchctl unsetenv PATH"
fi

cat <<EOF

gopls is installed for Nova.

Next steps:
  1. Fully quit Nova (Cmd-Q) and reopen your Go module (folder with go.mod).
  2. Settings → Languages → gopls: enabled for go.
  3. Open any .go file; hover and go-to-definition should work once gopls has
     indexed the module.

Note: gopls does not merely need to BE on PATH — it shells out to \`go\`. Given
a PATH with no Go toolchain it starts, loads zero workspace folders, and logs
"go command required, not found" while otherwise looking healthy. An absolute
path to the gopls binary therefore does NOT sidestep the PATH problem.

Fallback, if you would rather not change the PATH every GUI app inherits:
wrap gopls in a launcher that sets its own PATH, and point Nova at the wrapper.

Paste this as-is; the WRAPPER terminator has to stay at column 0.

cat > ${LOCAL_BIN}/gopls-nova <<'WRAPPER'
#!/bin/sh
export PATH="\$HOME/.local/share/mise/shims:\$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/local/go/bin:\$PATH"
exec "\$HOME/.local/bin/gopls" "\$@"
WRAPPER
chmod +x ${LOCAL_BIN}/gopls-nova

Then set:
  Custom Language Server
    path: ${LOCAL_BIN}/gopls-nova
    args: (none)
    languages: go

EOF
