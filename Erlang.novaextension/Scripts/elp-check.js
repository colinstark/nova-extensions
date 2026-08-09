/**
 * One-shot readiness check for ELP when this extension activates.
 * Does not manage or launch ELP (Nova 14's registry / custom LS owns that).
 *
 * Without ELP, Nova still has Tree-sitter highlighting, folding, symbols and
 * this extension's offline completions — but no hover, no go-to-definition and
 * no project-wide diagnostics. That degradation is silent, which is exactly how
 * the Elixir side went wrong, so warn once instead.
 */

function expand(path) {
  return nova.path.expanduser(path);
}

function pathExists(path) {
  if (!path) {
    return false;
  }
  try {
    return Boolean(nova.fs.stat(path));
  } catch (error) {
    return false;
  }
}

function isExecutableFile(path) {
  if (!pathExists(path)) {
    return false;
  }
  try {
    const stats = nova.fs.stat(path);
    if (stats.isDirectory && stats.isDirectory()) {
      return false;
    }
    // When Nova exposes a POSIX mode, require at least one execute bit so a
    // zero-byte download named `elp` does not silence the missing-tool warn.
    if (typeof stats.mode === "number") {
      return (stats.mode & 0o111) !== 0;
    }
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Where ELP is found, most specific first.
 *
 * The Nova-managed layout is `Tools/packages/elp/elp` with a `Tools/bin/elp`
 * symlink pointing at it — note there is no `bin/` level inside the package,
 * unlike some registry packages, so both spellings are probed.
 */
function fixedCandidatePaths() {
  return [
    expand("~/.local/bin/elp"),
    expand("~/.local/share/mise/shims/elp"),
    expand("~/.asdf/shims/elp"),
    "/opt/homebrew/bin/elp",
    "/usr/local/bin/elp",
    expand("~/Library/Application Support/Nova/Tools/bin/elp"),
    expand("~/Library/Application Support/Nova/Tools/packages/elp/elp"),
    expand("~/Library/Application Support/Nova/Tools/packages/elp/bin/elp"),
  ];
}

/**
 * Directories searched for `elp`.
 *
 * Nova itself runs with a bare `/usr/bin:/bin:/usr/sbin:/sbin`, so anything
 * installed by Homebrew or a version manager is invisible unless it is named
 * explicitly here.
 */
const TOOL_PATH_PARTS = [
  "~/.local/bin",
  "~/.local/share/mise/shims",
  "~/.asdf/shims",
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "~/Library/Application Support/Nova/Tools/bin",
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
];

function discoveryPath() {
  let existing = null;
  try {
    existing =
      (typeof nova.environment !== "undefined" &&
        nova.environment &&
        (nova.environment.PATH || nova.environment.path)) ||
      null;
  } catch (error) {
    existing = null;
  }
  if (typeof existing !== "string") {
    existing = null;
  }

  const parts = TOOL_PATH_PARTS.map(expand);
  if (existing && existing.length) {
    parts.push(existing);
  }
  return parts.join(":");
}

function runWhich(name) {
  return new Promise((resolve) => {
    let process;
    try {
      process = new Process("/usr/bin/env", {
        args: ["which", name],
        env: { PATH: discoveryPath() },
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve(null);
      return;
    }

    let stdout = "";
    process.onStdout((line) => {
      stdout += line;
    });
    process.onDidExit((status) => {
      if (status !== 0) {
        resolve(null);
        return;
      }
      // `which` can report a stale shim whose target no longer exists, so the
      // hit only counts if it is a real executable file.
      const path = stdout.trim().split("\n")[0];
      resolve(path && isExecutableFile(path) ? path : null);
    });
    try {
      process.start();
    } catch (error) {
      resolve(null);
    }
  });
}

function findElpBinary() {
  const fixed = fixedCandidatePaths();
  for (let i = 0; i < fixed.length; i++) {
    if (isExecutableFile(fixed[i])) {
      return fixed[i];
    }
  }
  return null;
}

/**
 * Whether the open workspace is a rebar3 project.
 *
 * The rebar3 dependency below is only real for these; warning about it in an
 * erlang.mk or loose-file workspace would be noise.
 */
function workspaceUsesRebar() {
  let root = null;
  try {
    root = nova.workspace.path || null;
  } catch (error) {
    root = null;
  }
  if (!root) {
    return false;
  }
  return pathExists(nova.path.join(root, "rebar.config"));
}

/**
 * ELP shells out to the build tool to load a project — finding the `elp`
 * binary says nothing about whether it can actually read one.
 *
 * For a rebar3 project it runs `rebar3 as test version`. With no rebar3 on
 * PATH that spawn fails with ENOENT, and ELP surfaces the raw Rust error:
 *
 *     No such file or directory (os error 2)
 *
 * which names neither rebar3 nor ELP, and reads like a broken install.
 */
async function checkProjectToolchain() {
  if (!workspaceUsesRebar()) {
    return;
  }

  const rebar = await runWhich("rebar3");
  if (rebar) {
    console.log(`Erlang extension: rebar3 available at ${rebar}`);
    return;
  }

  console.error(
    "Erlang extension: this workspace has a rebar.config but no rebar3 was " +
      "found on PATH. ELP runs `rebar3 as test version` to load a rebar3 " +
      'project; without it, ELP reports "No such file or directory ' +
      '(os error 2)" and answers nothing. Install rebar3 (`brew install ' +
      "rebar3`, `mise use -g erlang-rebar3`), then FULLY QUIT AND REOPEN " +
      "Nova — ELP caches the failed project load, so installing rebar3 " +
      "alone appears to change nothing."
  );

  notifyOnce(
    "rebar3-missing",
    "rebar3 not found",
    "ELP needs rebar3 to load this project and will report “No such file or directory (os error 2)” without it. Install rebar3, then fully quit and reopen Nova — ELP caches the failed load, so installing alone looks like it changed nothing."
  );
}

/**
 * Warn at most once per workspace.
 *
 * The "already warned" flag is only written once the notification has actually
 * been delivered. Recording it up front would mean that a failed `add` — or a
 * window with no workspace config to read — permanently suppressed the
 * warning, which is the silent degradation this check exists to prevent.
 */
function notifyOnce(key, title, body) {
  const storageKey = `elp-check.${key}`;
  try {
    if (nova.workspace.config.get(storageKey) === true) {
      return;
    }
  } catch (error) {
    // No workspace config: warn anyway rather than swallow the notification.
  }

  const request = new NotificationRequest(`erlang-elp-check-${key}`);
  request.title = title;
  request.body = body;
  nova.notifications.add(request).then(
    () => {
      try {
        nova.workspace.config.set(storageKey, true);
      } catch (error) {
        // Unable to persist: at worst the warning repeats next activation.
      }
    },
    (error) => {
      console.error(error);
    }
  );
}

async function checkElpReadiness() {
  const found = findElpBinary() || (await runWhich("elp"));

  if (found) {
    // A present binary is the weaker half of readiness; check what ELP needs
    // to actually read the project too.
    await checkProjectToolchain();
    console.log(`Erlang extension: ELP binary available at ${found}`);
    console.log(
      "A present binary is not proof Nova launches it. Nova reports what it " +
        "actually resolved in Settings → Languages → Erlang → ELP under " +
        '"Location"; if that reads "not found", the command is not on the ' +
        "login-shell PATH Nova searches."
    );
    console.log(
      "If ELP starts and then dies, check the Extension Console for the " +
        "exit reason before changing any setting — a language server that " +
        "writes relative to its working directory can fail outright, because " +
        "Nova starts servers with an empty workdir (cwd is /, which is " +
        "read-only on macOS)."
    );
    return;
  }

  console.error(
    "Erlang extension: ELP not found in ~/.local/bin, mise/asdf shims, " +
      "Homebrew, /usr/local/bin, or Nova Tools. Hover, go-to-definition, and " +
      "project-wide diagnostics require ELP. Install the ELP package in Nova " +
      "Settings → Tools, enable it for erlang under Settings → Languages, " +
      "then fully quit and reopen Nova. `brew install " +
      "erlang-language-platform` also works."
  );

  notifyOnce(
    "missing",
    "ELP not found",
    "Hover and project-wide diagnostics need ELP. Highlighting, symbols, and offline completions still work. Install the ELP package in Nova Settings → Tools, enable it for erlang under Settings → Languages, then fully quit and reopen Nova."
  );
}

module.exports = {
  checkElpReadiness,
  checkProjectToolchain,
  workspaceUsesRebar,
  findElpBinary,
  fixedCandidatePaths,
  discoveryPath,
};
