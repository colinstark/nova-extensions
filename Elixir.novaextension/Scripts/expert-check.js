/**
 * One-shot readiness check for Expert when this extension activates.
 * Does not manage or launch Expert (Nova 14 registry / custom LS owns that).
 * Surfaces the hard-won PATH / engine pitfalls so they are not silent.
 *
 * When the registry-managed install is missing, we still look in common
 * user-managed locations (mise, Homebrew, ~/.local/bin, Nova Tools).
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
    // Prefer regular files / symlinks; skip directories.
    if (stats.isDirectory && stats.isDirectory()) {
      return false;
    }
    // When Nova exposes a POSIX mode, require at least one execute bit so a
    // zero-byte download named `expert` does not silence the missing-tool warn.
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
 */
function fixedCandidatePaths() {
  return [
    expand("~/.local/bin/expert"),
    expand("~/.local/share/mise/shims/expert"),
    expand("~/.asdf/shims/expert"),
    expand("~/.asdf/shims/expert_darwin_arm64"),
    "/opt/homebrew/bin/expert",
    "/usr/local/bin/expert",
    expand("~/Library/Application Support/Nova/Tools/bin/expert"),
    expand(
      "~/Library/Application Support/Nova/Tools/packages/expert/bin/expert"
    ),
    expand(
      "~/Library/Application Support/Nova/Tools/packages/expert/bin/expert_darwin_arm64"
    ),
  ];
}

/**
 * Walk mise installs for an `expert` binary without assuming a package name.
 * Covers: installs/expert/<ver>/bin/expert, installs/<tool>/<ver>/bin/expert,
 * and release-style expert_darwin_* names.
 */
function findInMiseInstalls() {
  const installsRoot = expand("~/.local/share/mise/installs");
  if (!pathExists(installsRoot)) {
    return null;
  }

  let tools;
  try {
    tools = nova.fs.listdir(installsRoot);
  } catch (error) {
    return null;
  }

  // Only walk tool dirs whose name mentions expert. Scanning every mise package
  // on activation was O(tools × versions) filesystem work for a binary that is
  // never installed under an unrelated tool name. PATH/`which` still covers
  // nonstandard layouts via discoveryPath().
  const expertTools = tools.filter(
    (name) => name.toLowerCase().indexOf("expert") !== -1
  );
  if (expertTools.length === 0) {
    return null;
  }

  for (let t = 0; t < expertTools.length; t++) {
    const toolDir = nova.path.join(installsRoot, expertTools[t]);
    if (!pathExists(toolDir)) {
      continue;
    }
    let versions;
    try {
      versions = nova.fs.listdir(toolDir);
    } catch (error) {
      continue;
    }

    // Prefer "latest" then lexical reverse (newer version strings last → first).
    const versionNames = versions.slice().sort((a, b) => {
      if (a === "latest") {
        return -1;
      }
      if (b === "latest") {
        return 1;
      }
      return a < b ? 1 : a > b ? -1 : 0;
    });

    for (let v = 0; v < versionNames.length; v++) {
      const versionDir = nova.path.join(toolDir, versionNames[v]);
      const candidates = [
        nova.path.join(versionDir, "bin", "expert"),
        nova.path.join(versionDir, "expert"),
        nova.path.join(versionDir, "bin", "expert_darwin_arm64"),
        nova.path.join(versionDir, "bin", "expert_darwin_amd64"),
        nova.path.join(versionDir, "expert_darwin_arm64"),
        nova.path.join(versionDir, "expert_darwin_amd64"),
      ];
      for (let c = 0; c < candidates.length; c++) {
        if (isExecutableFile(candidates[c])) {
          return candidates[c];
        }
      }
    }
  }

  return null;
}

/** Expert-specific directory that is not on the general tool PATH. */
const EXPERT_PATH_PARTS = [
  "~/Library/Application Support/Nova/Tools/packages/expert/bin",
];

/**
 * PATH used when asking the environment for `expert`. Includes mise/Homebrew
 * even when Nova's process PATH is the minimal GUI set.
 *
 * This must stay derived from core.TOOL_PATH_PARTS. A private copy of the list
 * drifted from it and dropped `~/.mix/escripts`, which is exactly where
 * `mix escript.install` puts Expert — so a perfectly working install was
 * reported as missing.
 */
function discoveryPath() {
  let existing = null;
  try {
    // nova.environment is an Environment; PATH may be available as a property.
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

  return core.buildToolPath(expand, existing, EXPERT_PATH_PARTS);
}

function findExpertBinary() {
  const fixed = fixedCandidatePaths();
  for (let i = 0; i < fixed.length; i++) {
    if (isExecutableFile(fixed[i])) {
      return fixed[i];
    }
  }

  const mise = findInMiseInstalls();
  if (mise) {
    return mise;
  }

  return null;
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
      // hit only counts if it is a real file. This check used to be written so
      // that both branches returned the path, making it a no-op.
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

async function checkExpertToolchain(which) {
  const find = typeof which === "function" ? which : runWhich;
  const required = ["erl", "elixir", "mix"];
  const resolved = await Promise.all(required.map((name) => find(name)));
  return required.filter((name, index) => !resolved[index]);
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
  const storageKey = `expert-check.${key}`;
  try {
    if (nova.workspace.config.get(storageKey) === true) {
      return;
    }
  } catch (error) {
    // No workspace config: warn anyway rather than swallow the notification.
  }

  const request = new NotificationRequest(`elixir-expert-check-${key}`);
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

async function checkExpertReadiness() {
  const found = findExpertBinary() || (await runWhich("expert"));
  if (found) {
    const missing = await checkExpertToolchain();
    if (missing.length) {
      const names = missing.join(", ");
      console.error(
        `Elixir extension: Expert is present at ${found}, but it is not ready: ` +
          `${names} ${missing.length === 1 ? "is" : "are"} missing from PATH. ` +
          "Expert shells out to the Erlang and Elixir toolchains while loading a project."
      );
      notifyOnce(
        "toolchain-missing",
        "Expert toolchain incomplete",
        `Expert is installed, but ${names} ${missing.length === 1 ? "is" : "are"} missing from PATH. Install Erlang and Elixir normally, then fully quit and reopen Nova.`
      );
      return;
    }

    console.log(
      `Elixir extension: Expert and required runtimes are ready at ${found}`
    );
    console.log(
      "If Nova's registry is not launching Expert, set a Custom Language " +
        "Server to that absolute path with args: --stdio"
    );
    console.log(
      "If hover/cross-file completion still fail, wait for " +
        '"Engine initialized" in .expert/expert.log (see README).'
    );
    // Nova puts the login-shell PATH ahead of its own Tools/bin, so a copy
    // outside Tools/bin wins over the managed install and pins Expert to that
    // binary across upgrades. Worth saying once; it is invisible otherwise.
    if (found.indexOf("/Nova/Tools/") === -1) {
      console.log(
        "Note: this Expert is outside Nova's Tools/bin (" +
          found +
          "), so it overrides any version installed from Settings → Tools."
      );
    }
    return;
  }

  console.error(
    "Elixir extension: Expert binary not found in registry-managed paths, " +
      "~/.local/bin, mise shims/installs, Homebrew, asdf shims, or Nova " +
      "Tools/bin. Cross-file completion, hover, and diagnostics require Expert. " +
      "Install the Expert package in Nova Settings → Tools, enable it for " +
      "elixir/heex/eex under Settings → Languages, then quit and reopen Nova."
  );

  notifyOnce(
    "missing",
    "Expert not found",
    "Hover and project-wide completion need Expert. Install it in Nova Settings → Tools, enable it for elixir/heex/eex under Settings → Languages, then fully quit and reopen Nova."
  );
}

module.exports = {
  checkExpertReadiness,
  checkExpertToolchain,
  findExpertBinary,
  findInMiseInstalls,
  discoveryPath,
};
