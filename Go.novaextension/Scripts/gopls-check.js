/**
 * One-shot readiness check for gopls when this extension activates.
 * Does not manage or launch gopls (Nova 14's registry / custom LS owns that).
 *
 * Without gopls, Nova still has Tree-sitter highlighting, folding, symbols and
 * this extension's offline completions — but no hover, no go-to-definition and
 * no diagnostics. That degradation is silent, which is exactly how the Elixir
 * side went wrong, so warn once instead.
 */

const core = require("./core.js");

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
    // zero-byte download named `gopls` does not silence the missing-tool warn.
    if (typeof stats.mode === "number") {
      return (stats.mode & 0o111) !== 0;
    }
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Fixed candidates first (fast, no directory walks).
 *
 * `go install` writes to GOBIN when it is set, which version managers often
 * point inside their own toolchain directory rather than ~/go/bin — so the
 * environment is consulted before the conventional locations.
 */
function fixedCandidatePaths() {
  const candidates = [];

  const fromEnv = (name) => {
    try {
      if (typeof nova.environment !== "undefined" && nova.environment) {
        return nova.environment[name] || null;
      }
    } catch (error) {
      // ignore
    }
    return null;
  };

  const gobin = fromEnv("GOBIN");
  if (gobin) {
    candidates.push(nova.path.join(gobin, "gopls"));
  }
  const gopath = fromEnv("GOPATH");
  if (gopath) {
    candidates.push(nova.path.join(gopath, "bin", "gopls"));
  }

  candidates.push(
    expand("~/go/bin/gopls"),
    expand("~/.local/bin/gopls"),
    expand("~/.local/share/mise/shims/gopls"),
    expand("~/.asdf/shims/gopls"),
    "/opt/homebrew/bin/gopls",
    "/usr/local/bin/gopls",
    "/usr/local/go/bin/gopls",
    expand("~/Library/Application Support/Nova/Tools/bin/gopls"),
    expand("~/Library/Application Support/Nova/Tools/packages/gopls/bin/gopls")
  );

  return candidates;
}

/**
 * Ask the Go toolchain where binaries land, then look there. Covers GOBIN
 * values this extension cannot guess, including version-manager layouts.
 */
function runGoEnvGopath() {
  return new Promise((resolve) => {
    let process;
    try {
      const { toolEnv } = require("./env.js");
      process = new Process("/usr/bin/env", {
        args: ["go", "env", "GOBIN", "GOPATH"],
        env: toolEnv(),
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      resolve([]);
      return;
    }

    let stdout = "";
    process.onStdout((line) => {
      stdout += line;
    });
    process.onDidExit((status) => {
      if (status !== 0) {
        resolve([]);
        return;
      }
      const { gobin, gopath } = core.parseGoEnvPaths(stdout);
      const found = [];
      if (gobin) {
        found.push(nova.path.join(gobin, "gopls"));
      }
      if (gopath) {
        found.push(nova.path.join(gopath, "bin", "gopls"));
      }
      resolve(found);
    });
    try {
      process.start();
    } catch (error) {
      resolve([]);
    }
  });
}

function findGoplsBinary() {
  const fixed = fixedCandidatePaths();
  for (let i = 0; i < fixed.length; i++) {
    if (isExecutableFile(fixed[i])) {
      return fixed[i];
    }
  }
  return null;
}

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
  return core.buildToolPath(
    expand,
    typeof existing === "string" ? existing : null
  );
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

async function checkGoToolchain(which) {
  const find = typeof which === "function" ? which : runWhich;
  return Boolean(await find("go"));
}

/**
 * Warn at most once per workspace.
 *
 * The "already warned" flag is only written once the notification has actually
 * been delivered. Recording it up front meant that a failed `add` — or a window
 * with no workspace config to read — permanently suppressed the warning, which
 * is the silent degradation this check exists to prevent.
 */
function notifyOnce(key, title, body) {
  const storageKey = `gopls-check.${key}`;
  try {
    if (nova.workspace.config.get(storageKey) === true) {
      return;
    }
  } catch (error) {
    // No workspace config: warn anyway rather than swallow the notification.
  }

  const request = new NotificationRequest(`go-gopls-check-${key}`);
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

async function checkGoplsReadiness() {
  let found = findGoplsBinary();

  if (!found) {
    const candidates = await runGoEnvGopath();
    for (let i = 0; i < candidates.length; i++) {
      if (isExecutableFile(candidates[i])) {
        found = candidates[i];
        break;
      }
    }
  }

  if (found) {
    if (!(await checkGoToolchain())) {
      console.error(
        `Go extension: gopls is present at ${found}, but it is not ready: ` +
          "go is missing from PATH. gopls starts without it but cannot load workspace folders."
      );
      notifyOnce(
        "go-missing",
        "Go toolchain not found",
        "gopls is installed, but the go command is missing from PATH, so it cannot load this workspace. Install Go normally, then fully quit and reopen Nova."
      );
      return;
    }

    console.log(`Go extension: gopls and go are ready at ${found}`);
    console.log(
      "If Nova's registry is not launching gopls, set a Custom Language " +
        "Server to that absolute path with no arguments. Note that gopls " +
        "also shells out to `go`: given a PATH with no Go toolchain it " +
        "starts, loads no workspace folders, and logs \"go command " +
        "required, not found\" instead of failing outright. An absolute " +
        "path locates gopls; it does not let gopls locate go."
    );
    return;
  }

  // The local registry exposes a pkg:golang capability probe, but Nova 14.1
  // rejects that package type. Any normal install works — Nova launches
  // language servers with a login-shell PATH, so no further setup follows.
  console.error(
    "Go extension: gopls not found in GOBIN, GOPATH/bin, ~/go/bin, " +
      "Homebrew, /usr/local/go/bin, mise/asdf shims, or Nova Tools/bin. " +
      "Hover, go-to-definition, and diagnostics require gopls. Install it " +
      "with: mise use -g go:golang.org/x/tools/gopls@latest, brew install " +
      "gopls, or go install golang.org/x/tools/gopls@latest — then reopen " +
      "Nova. If Nova's Tools UI rejects pkg:golang, use one of these manual " +
      "install routes; gopls ships no release binaries."
  );

  notifyOnce(
    "missing",
    "gopls not found",
    "Hover, go-to-definition, and diagnostics need gopls. Highlighting, symbols, and offline completions still work. Install it with `brew install gopls`, `mise use -g go:golang.org/x/tools/gopls@latest`, or `go install golang.org/x/tools/gopls@latest`, then fully quit and reopen Nova."
  );
}

module.exports = {
  checkGoplsReadiness,
  checkGoToolchain,
  findGoplsBinary,
  fixedCandidatePaths,
  discoveryPath,
};
