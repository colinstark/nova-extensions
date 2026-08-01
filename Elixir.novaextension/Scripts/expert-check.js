/**
 * One-shot readiness check for Expert when this extension activates.
 * Does not manage or launch Expert (Nova 14 registry / custom LS owns that).
 * Surfaces the hard-won PATH / engine pitfalls so they are not silent.
 */

const CANDIDATE_EXPERT_PATHS = [
  // Prefer user install locations used by scripts/install-expert-for-nova.sh
  nova.path.expanduser("~/.local/bin/expert"),
  "/opt/homebrew/bin/expert",
  "/usr/local/bin/expert",
];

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

function findExpertBinary() {
  for (let i = 0; i < CANDIDATE_EXPERT_PATHS.length; i++) {
    const candidate = CANDIDATE_EXPERT_PATHS[i];
    if (pathExists(candidate)) {
      return candidate;
    }
  }
  return null;
}

function runWhichExpert() {
  return new Promise((resolve) => {
    let process;
    try {
      process = new Process("/usr/bin/env", {
        args: ["which", "expert"],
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
        resolve(path || null);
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
      "If hover/cross-file completion still fail, wait for " +
        '"Engine initialized" in .expert/expert.log (see README).'
    );
    return;
  }

  console.error(
    "Elixir extension: Expert binary not found. Cross-file completion, " +
      "hover, and diagnostics require Expert. Run " +
      "scripts/install-expert-for-nova.sh from the extension source repo, " +
      "then quit and reopen Nova. Or set a Custom Language Server path to " +
      "the expert binary with args: --stdio"
  );

  notifyOnce(
    "missing",
    "Expert not found",
    "Hover and project-wide completion need Expert. Run scripts/install-expert-for-nova.sh, then fully quit and reopen Nova. Or add a Custom Language Server: /path/to/expert --stdio."
  );
}

module.exports = { checkExpertReadiness, findExpertBinary };
