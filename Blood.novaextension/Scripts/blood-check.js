/**
 * One-shot readiness check for Blood when this extension activates.
 * Does not manage or launch `blood lsp` (Nova 14's registry owns that).
 *
 * Without the server, highlighting and offline completions keep working while
 * hover, navigation, and diagnostics silently do not, so warn once instead.
 */

// Nova itself runs with a bare `/usr/bin:/bin:/usr/sbin:/sbin`, so installs by
// Blood's own installer or a version manager must be named explicitly.
const TOOL_PATH_PARTS = [
  "~/.blood/bin",
  "~/.local/bin",
  "~/.local/share/mise/shims",
  "~/.asdf/shims",
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "/usr/bin",
  "/bin",
];

/**
 * Run `blood --version` and resolve `{ status, output }`.
 *
 * The language server is the compiler binary, so running it covers what a file
 * check cannot: a dangling shim, a wrong-architecture build, or a version
 * manager with no version selected. `env` exits 127 when nothing is found.
 */
function runBloodVersion() {
  return new Promise((resolve, reject) => {
    const process = new Process("/usr/bin/env", {
      args: ["blood", "--version"],
      env: {
        HOME: nova.path.expanduser("~"),
        PATH: TOOL_PATH_PARTS.map(nova.path.expanduser).join(":"),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const collect = (line) => {
      output += line;
    };
    process.onStdout(collect);
    process.onStderr(collect);
    process.onDidExit((status) => resolve({ status, output: output.trim() }));
    try {
      process.start();
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Warn at most once per workspace. The flag is written only after delivery, so
 * a failed notification does not suppress the warning forever.
 */
async function notifyOnce(key, title, body) {
  const storageKey = `blood-check.${key}`;
  if (nova.workspace.config.get(storageKey) === true) {
    return;
  }
  const request = new NotificationRequest(`blood-check-${key}`);
  request.title = title;
  request.body = body;
  await nova.notifications.add(request);
  nova.workspace.config.set(storageKey, true);
}

async function checkBloodReadiness(run = runBloodVersion, notify = notifyOnce) {
  const { status, output } = await run();

  if (status === 0) {
    console.log(`Blood extension: found ${output}`);
    console.log(
      "This does not prove Nova launches the server. Check Settings → " +
        'Languages → Blood → Blood: if "Location" reads "not found", `blood` ' +
        "is not on the shell PATH Nova searches."
    );
    return "ready";
  }

  if (status === 127) {
    console.error(
      "Blood extension: blood not found in ~/.blood/bin, ~/.local/bin, " +
        "mise/asdf shims, Homebrew, or /usr/local/bin."
    );
    await notify(
      "missing",
      "Blood not found",
      "Hover, navigation, and diagnostics need Blood. Highlighting, symbols, and offline completions still work. Install it (for example `mise use -g blood`), then fully quit and reopen Nova."
    );
    return "missing";
  }

  console.error(
    `Blood extension: \`blood --version\` exited with ${status}: ${output}`
  );
  await notify(
    "broken",
    "Blood does not run",
    "Blood is installed, but `blood --version` fails, so hover, navigation, and diagnostics will not work. The Extension Console shows the error."
  );
  return "broken";
}

module.exports = { checkBloodReadiness };
