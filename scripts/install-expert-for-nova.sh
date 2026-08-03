#!/bin/bash
# Install Expert for Nova 14 and fix the GUI PATH / erl issues that prevent
# the project engine (and thus hover, cross-file completion, diagnostics)
# from initializing.
#
# Safe to re-run. Does not open a PR, commit, or publish.
set -euo pipefail

VERSION="${EXPERT_VERSION:-v0.1.8}"
ARCH="$(uname -m)"
case "$ARCH" in
  arm64) ASSET="expert_darwin_arm64" ;;
  x86_64) ASSET="expert_darwin_amd64" ;;
  *)
    echo "Unsupported architecture: $ARCH" >&2
    exit 1
    ;;
esac

# Official releases live under expert-lsp/expert (not elixir-lang/expert).
URL="https://github.com/expert-lsp/expert/releases/download/${VERSION}/${ASSET}"

LOCAL_BIN="${HOME}/.local/bin"
BREW_BIN="/opt/homebrew/bin"
MISE_SHIMS="${HOME}/.local/share/mise/shims"
NOVA_TOOLS_BIN="${HOME}/Library/Application Support/Nova/Tools/bin"
CACHE_DIR="${HOME}/.cache/nova-expert"
ERL_ROOT_CANDIDATES=(
  "${HOME}/.local/share/mise/installs/erlang/latest"
  "${HOME}/.local/share/mise/installs/erlang/29.0.1"
  "${HOME}/.local/share/mise/installs/erlang/29"
)
ELIXIR_BIN_CANDIDATES=(
  "${HOME}/.local/share/mise/installs/elixir/1.20.0-otp-29/bin"
  "${HOME}/.local/share/mise/installs/elixir/latest/bin"
)

# A version-manager shim must never be copied into a GUI-visible location: it
# only works when the manager itself is on PATH, which under Nova it is not.
#
# mise shims are not scripts — they are symlinks to the mise executable itself
# (~/.local/share/mise/shims/mix -> /opt/homebrew/bin/mise), so a bare
# `readlink -f` resolves to `mise` and would install the multiplexer under the
# name `expert`. Detect shims by location and by symlink target, then ask the
# manager for the real path.
is_shim_path() {
  local candidate="$1" target
  case "$candidate" in
    *"/mise/shims/"* | *"/.asdf/shims/"*) return 0 ;;
  esac
  target="$(readlink "$candidate" 2>/dev/null || true)"
  case "$(basename "${target:-none}")" in
    mise | asdf) return 0 ;;
  esac
  return 1
}

resolve_through_shim() {
  local candidate="$1"
  local real=""

  if is_shim_path "$candidate"; then
    case "$candidate" in
      *"/.asdf/shims/"*) real="$(asdf which expert 2>/dev/null || true)" ;;
      *) real="$(mise which expert 2>/dev/null || true)" ;;
    esac
    if [[ -z "$real" ]]; then
      real="$(mise which expert 2>/dev/null || asdf which expert 2>/dev/null || true)"
    fi
    if [[ -n "$real" && -x "$real" ]] && ! is_shim_path "$real"; then
      echo "$real"
      return 0
    fi
    return 1
  fi

  # Plain symlink: follow it when the platform's readlink supports -f.
  if [[ -L "$candidate" ]]; then
    real="$(readlink -f "$candidate" 2>/dev/null || true)"
    if [[ -n "$real" && -x "$real" ]] && ! is_shim_path "$real"; then
      echo "$real"
      return 0
    fi
  fi

  echo "$candidate"
  return 0
}

# If Expert is already installed via mise (shim or package), prefer that path
# for linking into GUI-visible locations instead of re-downloading.
resolve_existing_expert() {
  local candidate resolved
  for candidate in \
    "${MISE_SHIMS}/expert" \
    "${LOCAL_BIN}/expert" \
    "${BREW_BIN}/expert" \
    "${NOVA_TOOLS_BIN}/expert" \
    "${HOME}/.asdf/shims/expert"
  do
    if [[ -x "$candidate" && ! -d "$candidate" ]]; then
      if resolved="$(resolve_through_shim "$candidate")"; then
        # Last guard: never hand back the version manager itself.
        case "$(basename "$resolved")" in
          mise | asdf) ;;
          *)
            echo "$resolved"
            return 0
            ;;
        esac
      fi
      # A shim we could not resolve is useless to Nova; keep looking.
    fi
  done
  # Scan mise installs for expert-* package layouts
  local installs="${HOME}/.local/share/mise/installs"
  if [[ -d "$installs" ]]; then
    local found
    found="$(find "$installs" -type f \( -name expert -o -name 'expert_darwin_*' \) 2>/dev/null | head -1 || true)"
    if [[ -n "$found" && -x "$found" ]]; then
      echo "$found"
      return 0
    fi
  fi
  return 1
}

mkdir -p "$LOCAL_BIN" "$CACHE_DIR" "$NOVA_TOOLS_BIN"

EXISTING="$(resolve_existing_expert || true)"
if [[ -n "${EXISTING}" && "${EXPERT_FORCE_DOWNLOAD:-}" != "1" ]]; then
  echo "==> Found existing Expert at ${EXISTING} (set EXPERT_FORCE_DOWNLOAD=1 to re-fetch ${VERSION})"
  cp -f "${EXISTING}" "${LOCAL_BIN}/expert"
  chmod +x "${LOCAL_BIN}/expert"
else
  echo "==> Downloading Expert ${VERSION} (${ASSET})"
  curl -fL --retry 3 -o "${CACHE_DIR}/${ASSET}" "$URL"
  chmod +x "${CACHE_DIR}/${ASSET}"
  cp -f "${CACHE_DIR}/${ASSET}" "${LOCAL_BIN}/expert"
  chmod +x "${LOCAL_BIN}/expert"
fi

cp -f "${LOCAL_BIN}/expert" "${NOVA_TOOLS_BIN}/expert"
chmod +x "${NOVA_TOOLS_BIN}/expert"

if [[ -d "$BREW_BIN" && -w "$BREW_BIN" ]]; then
  ln -sfn "${LOCAL_BIN}/expert" "${BREW_BIN}/expert"
  echo "==> Linked ${BREW_BIN}/expert"
fi

# Expose on mise shims path when that directory exists (GUI PATH often includes it
# after install script sets launchctl PATH).
if [[ -d "$MISE_SHIMS" && -w "$MISE_SHIMS" ]]; then
  ln -sfn "${LOCAL_BIN}/expert" "${MISE_SHIMS}/expert"
  echo "==> Linked ${MISE_SHIMS}/expert"
fi

echo "==> Expert $(${LOCAL_BIN}/expert --version 2>/dev/null || echo "(version check failed)")"

# Newest erts-* directory under an OTP root, or nothing.
newest_erts() {
  local root="$1"
  local erts
  # Do not test a glob inside [[ ]] — bash performs no pathname expansion
  # there, so the pattern is compared literally and never matches.
  for erts in "$root"/erts-*; do
    [[ -x "${erts}/bin/erlexec" ]] || continue
    echo "$erts"
  done | sort -V | tail -1
}

# Nova GUI apps often start with PATH=/usr/bin:/bin:/usr/sbin:/sbin only.
# Put a working erl wrapper first so Expert can build its project engine.
resolve_erl_root() {
  local candidate
  for candidate in "${ERL_ROOT_CANDIDATES[@]}"; do
    [[ -d "$candidate" ]] || continue
    if [[ -n "$(newest_erts "$candidate")" ]]; then
      echo "$candidate"
      return 0
    fi
  done
  # Fall back to erl on PATH
  if command -v erl >/dev/null 2>&1; then
    local erl_path erl_root
    erl_path="$(command -v erl)"
    # Prefer real install path when mise is used
    if [[ "$erl_path" == *"/mise/installs/erlang/"* ]]; then
      dirname "$(dirname "$erl_path")"
      return 0
    fi
    # Otherwise accept any OTP root that carries a usable erts-*.
    erl_root="$(dirname "$(dirname "$erl_path")")"
    if [[ -n "$(newest_erts "$erl_root")" ]]; then
      echo "$erl_root"
      return 0
    fi
  fi
  return 1
}

write_erl_wrapper() {
  local dest="$1"
  local root="$2"
  local erts_dir
  erts_dir="$(newest_erts "$root")"
  if [[ -z "$erts_dir" ]]; then
    echo "warning: no erts-*/bin/erlexec under ${root}; skipping erl wrapper" >&2
    return 1
  fi
  cat >"$dest" <<EOF
#!/bin/sh
# Generated by scripts/install-expert-for-nova.sh
# Direct erlexec launch: mise's stock erl script breaks when symlinked.
export ROOTDIR="${root}"
export BINDIR="${erts_dir}/bin"
export EMU=beam
export PROGNAME=erl
exec "\$BINDIR/erlexec" \${1+"\$@"}
EOF
  chmod +x "$dest"
}

if ERL_ROOT="$(resolve_erl_root)"; then
  echo "==> Writing erl wrapper for Expert engine builds (ROOTDIR=${ERL_ROOT})"
  # `|| true`: a missing erts is a warning from write_erl_wrapper, not a reason
  # to abort the whole install under `set -e`.
  write_erl_wrapper "${LOCAL_BIN}/erl" "$ERL_ROOT" || true
  if [[ -d "$BREW_BIN" && -w "$BREW_BIN" ]]; then
    write_erl_wrapper "${BREW_BIN}/erl" "$ERL_ROOT" || true
  fi
  if "${LOCAL_BIN}/erl" -noshell -eval 'io:format("ok~n"), halt(0).' >/dev/null 2>&1; then
    echo "==> erl wrapper OK"
  else
    echo "warning: erl wrapper did not return ok; Expert engine builds may hang" >&2
  fi
else
  echo "warning: could not locate Erlang install for erl wrapper" >&2
  echo "  Install Erlang (e.g. mise use -g erlang@29) so Expert can build its engine." >&2
fi

# Symlink elixir/mix into common GUI-visible locations when mise is used.
for elixir_bin in "${ELIXIR_BIN_CANDIDATES[@]}"; do
  if [[ -x "${elixir_bin}/elixir" ]]; then
    ln -sfn "${elixir_bin}/elixir" "${LOCAL_BIN}/elixir"
    ln -sfn "${elixir_bin}/mix" "${LOCAL_BIN}/mix"
    ln -sfn "${elixir_bin}/iex" "${LOCAL_BIN}/iex"
    if [[ -d "$BREW_BIN" && -w "$BREW_BIN" ]]; then
      ln -sfn "${elixir_bin}/elixir" "${BREW_BIN}/elixir"
      ln -sfn "${elixir_bin}/mix" "${BREW_BIN}/mix"
      ln -sfn "${elixir_bin}/iex" "${BREW_BIN}/iex"
    fi
    echo "==> Linked elixir/mix from ${elixir_bin}"
    break
  fi
done

# Expand GUI app PATH so Nova can find expert/elixir/erl without a custom LS path.
# Include mise shims: many Elixir/Erlang installs only exist there.
#
# launchctl setenv PATH applies to every GUI app launched afterwards, so this
# EXTENDS whatever is already set rather than replacing it. Overwriting it
# would silently strip entries other tools installed.
dedupe_path() {
  awk -v RS=: -v ORS= '
    $0 != "" && !seen[$0]++ { printf "%s%s", (n++ ? ":" : ""), $0 }
  '
}

if command -v launchctl >/dev/null 2>&1; then
  EXISTING_GUI_PATH="$(launchctl getenv PATH 2>/dev/null || true)"
  GUI_PATH="$(
    printf '%s' \
      "${LOCAL_BIN}:${MISE_SHIMS}:${BREW_BIN}:${EXISTING_GUI_PATH:+${EXISTING_GUI_PATH}:}/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" \
      | dedupe_path
  )"
  launchctl setenv PATH "$GUI_PATH" || true
  if [[ -n "${ERL_ROOT:-}" ]]; then
    launchctl setenv ERL_ROOTDIR "$ERL_ROOT" || true
  fi
  echo "==> Extended launchctl PATH for GUI apps (restart Nova to apply)"
  echo "    PATH=${GUI_PATH}"
  if [[ -n "$EXISTING_GUI_PATH" ]]; then
    echo "    previous: ${EXISTING_GUI_PATH}"
  fi
  echo "    undo with: launchctl unsetenv PATH${ERL_ROOT:+ && launchctl unsetenv ERL_ROOTDIR}"
fi

# Optionally clear a half-built engine cache when requested
if [[ "${EXPERT_CLEAN_ENGINE:-}" == "1" ]]; then
  echo "==> Clearing Expert engine cache (EXPERT_CLEAN_ENGINE=1)"
  rm -rf "${HOME}/Library/Caches/expert/${VERSION#v}"
fi

cat <<EOF

Expert is installed for Nova.

Next steps:
  1. Fully quit Nova (Cmd-Q) and reopen your Mix project (folder with mix.exs).
  2. Settings → Languages → Expert: enabled for elixir / heex / eex.
  3. Open any .ex file and wait for the engine (first run may take minutes).
  4. Confirm in the live log (cwd-dependent):
       tail -f .expert/expert.log
     or, if the workspace was opened via a monorepo parent:
       tail -f ~/Developer/nova/.expert/expert.log
     Look for: "Engine initialized for project <name>"

If hover/completion still say "before engine ... Ignoring", run:
  EXPERT_CLEAN_ENGINE=1 scripts/install-expert-for-nova.sh
  then quit Nova, kill stuck builds (pkill -f build_engine.exs), reopen.

Fallback (bypasses PATH entirely):
  Custom Language Server
    path: ${LOCAL_BIN}/expert
    args: --stdio
    languages: elixir, heex, eex

EOF
