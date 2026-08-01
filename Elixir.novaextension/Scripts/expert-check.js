/**
 * One-shot readiness check for Expert when this extension activates.
 * Does not manage or launch Expert (Nova 14 registry / custom LS owns that).
 * Surfaces the hard-won PATH / engine pitfalls so they are not silent.
 *
 * When the registry-managed install is missing, we still look in common
 * user-managed locations (mise, Homebrew, ~/.local/bin, Nova Tools).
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
    // Prefer regular files / symlinks; skip directories.
    if (stats.isDirectory && stats.isDirectory()) {
      return false;
    }
    return true;
  } catch (error) {
    return true;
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

  // Prefer an explicit "expert" tool dir if present.
  const ordered = tools.slice().sort((a, b) => {
    const aExpert = a.toLowerCase().indexOf("expert") !== -1 ? 0 : 1;
    const bExpert = b.toLowerCase().indexOf("expert") !== -1 ? 0 : 1;
    return aExpert - bExpert;
  });

  for (let t = 0; t < ordered.length; t++) {
    const toolDir = nova.path.join(installsRoot, ordered[t]);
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

/**
 * PATH used when asking the environment for `expert`. Includes mise/Homebrew
 * even when Nova's process PATH is the minimal GUI set.
 */
function discoveryPath() {
  const parts = [
    expand("~/.local/bin"),
    expand("~/.local/share/mise/shims"),
    expand("~/.asdf/shims"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    expand("~/Library/Application Support/Nova/Tools/bin"),
    expand("~/Library/Application Support/Nova/Tools/packages/expert/bin"),
    "/usr/bin",
    "/bin",
  ];

  try {
    // nova.environment is a Environment; PATH may be available as a property.
    const existing =
      (typeof nova.environment !== "undefined" &&
        nova.environment &&
        (nova.environment.PATH || nova.environment.path)) ||
      null;
    if (existing && typeof existing === "string") {
      parts.push(existing);
    }
  } catch (error) {
    // ignore
  }

  return parts.join(":");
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

function runWhichExpert() {
  return new Promise((resolve) => {
    let process;
    try {
      process = new Process("/usr/bin/env", {
        args: ["which", "expert"],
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
      if (status === 0) {
        const path = stdout.trim().split("\n")[0];
        resolve(path && isExecutableFile(path) ? path : path || null);
      } else {
        resolve(null);
      }
    });
    try {
      process.start();
    } catch (error) {
      resolve(null);
    }
  });
}

function notifyOnce(key, title, body) {
  const storageKey = `expert-check.${key}`;
  if (nova.workspace.config.get(storageKey) === true) {
    return;
  }
  nova.workspace.config.set(storageKey, true);

  const request = new NotificationRequest(`elixir-expert-check-${key}`);
  request.title = title;
  request.body = body;
  nova.notifications.add(request).catch((error) => {
    console.error(error);
  });
}

async function checkExpertReadiness() {
  const found = findExpertBinary() || (await runWhichExpert());
  if (found) {
    console.log(`Elixir extension: Expert binary available at ${found}`);
    console.log(
      "If Nova's registry is not launching Expert, set a Custom Language " +
        "Server to that absolute path with args: --stdio"
    );
    console.log(
      "If hover/cross-file completion still fail, wait for " +
        '"Engine initialized" in .expert/expert.log (see README).'
    );
    // Remind once that a found binary may still need Custom LS if registry
    // does not provide the tool (common when PATH is GUI-minimal).
    if (
      found.indexOf("/mise/") !== -1 ||
      found.indexOf("/.local/bin/") !== -1 ||
      found.indexOf("/opt/homebrew/") !== -1
    ) {
      console.log(
        "Tip: Nova often cannot see mise/Homebrew PATH. Prefer Custom LS " +
          "with the absolute path above, or run scripts/install-expert-for-nova.sh."
      );
    }
    return;
  }

  console.error(
    "Elixir extension: Expert binary not found in registry-managed paths, " +
      "~/.local/bin, mise shims/installs, Homebrew, asdf shims, or Nova " +
      "Tools/bin. Cross-file completion, hover, and diagnostics require Expert. " +
      "Run scripts/install-expert-for-nova.sh, then quit and reopen Nova. " +
      "Or set a Custom Language Server path to the expert binary with args: --stdio"
  );

  notifyOnce(
    "missing",
    "Expert not found",
    "Hover and project-wide completion need Expert. Checked mise, Homebrew, ~/.local/bin, and Nova Tools. Run scripts/install-expert-for-nova.sh, then fully quit and reopen Nova — or add a Custom Language Server with the absolute expert path and args --stdio."
  );
}

module.exports = {
  checkExpertReadiness,
  findExpertBinary,
  findInMiseInstalls,
  discoveryPath,
};
