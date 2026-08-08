/**
 * Command-palette / menu handlers for Mix workflows.
 * Shares argv builders with the task assistant (core.js).
 */

const core = require("./core.js");
const { toolEnv } = require("./env.js");

function notify(id, title, body) {
  const request = new NotificationRequest(id);
  request.title = title;
  request.body = body;
  nova.notifications.add(request).catch((error) => {
    console.error(error);
  });
}

function warn(message) {
  try {
    nova.workspace.showWarningMessage(message);
  } catch (error) {
    console.error(message);
  }
}

function editorFromArg(arg) {
  if (arg && typeof TextEditor !== "undefined" && TextEditor.isTextEditor(arg)) {
    return arg;
  }
  return nova.workspace.activeTextEditor || null;
}

function startDirFromEditor(editor) {
  if (editor && editor.document && editor.document.path) {
    return nova.path.dirname(editor.document.path);
  }
  return null;
}

function fsDeps() {
  return {
    join: (...parts) => nova.path.join(...parts),
    dirname: (p) => nova.path.dirname(p),
    pathExists: (candidate) => {
      try {
        return Boolean(nova.fs.stat(candidate));
      } catch (error) {
        return false;
      }
    },
    readText: (path) => {
      try {
        const file = nova.fs.open(path, "r");
        try {
          return file.read();
        } finally {
          file.close();
        }
      } catch (error) {
        return "";
      }
    },
  };
}

function mixRootFor(editor) {
  const deps = fsDeps();
  const startDir = startDirFromEditor(editor);
  const workspaceRoot = nova.workspace.path || null;
  return (
    core.resolveMixRoot(startDir, workspaceRoot, deps) ||
    core.resolveMixRoot(workspaceRoot, workspaceRoot, deps)
  );
}

/** Lines of output retained for failure notifications. */
const TAIL_LINES = 50;

/**
 * Bounded line buffer. Command output is only ever used for the last few lines
 * of a failure notification, so keeping the whole stream would grow without
 * limit — unacceptable for a long `mix test`, and unbounded for an IEx session
 * that stays up for hours.
 */
function createTail(limit) {
  const lines = [];
  return {
    push(chunk) {
      lines.push(chunk.replace(/\n$/, ""));
      if (lines.length > limit) {
        lines.splice(0, lines.length - limit);
      }
    },
    text() {
      return lines.join("\n");
    },
  };
}

/**
 * Every process started by a palette command. Persistent ones (IEx, Phoenix,
 * Observer) and awaited ones (mix test) alike are retained so deactivate can
 * terminate them instead of orphaning a BEAM node or a running test suite.
 */
const persistentProcesses = new Set();

/** Titles currently executing, so a command cannot be double-launched. */
const inFlight = new Set();

/**
 * Run /usr/bin/env with discrete args; stream output to Extension Console.
 * Returns a Promise resolving to { status, stdout, stderr } when waiting, or
 * to { process } as soon as a non-waiting process has started.
 */
function runProcess(args, cwd, options) {
  const wait = !options || options.wait !== false;
  const onExit = options && typeof options.onExit === "function" ? options.onExit : null;
  return new Promise((resolve, reject) => {
    let process;
    try {
      process = new Process("/usr/bin/env", {
        args: args,
        cwd: cwd || undefined,
        env: toolEnv(),
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      reject(error);
      return;
    }

    const stdout = createTail(wait ? TAIL_LINES : 0);
    const stderr = createTail(wait ? TAIL_LINES : 0);
    process.onStdout((line) => {
      stdout.push(line);
      console.log(line.replace(/\n$/, ""));
    });
    process.onStderr((line) => {
      stderr.push(line);
      console.error(line.replace(/\n$/, ""));
    });
    process.onDidExit((status) => {
      persistentProcesses.delete(process);
      if (onExit) {
        try {
          onExit(status);
        } catch (error) {
          // ignore listener failures
        }
      }
      if (wait) {
        resolve({ status, stdout: stdout.text(), stderr: stderr.text() });
      }
    });

    persistentProcesses.add(process);

    try {
      process.start();
    } catch (error) {
      persistentProcesses.delete(process);
      reject(error);
      return;
    }

    if (!wait) {
      resolve({ process });
    }
  });
}

/** Terminate anything still running. Called from deactivate. */
function disposeProcesses() {
  for (const process of persistentProcesses) {
    try {
      process.terminate();
    } catch (error) {
      // ignore
    }
  }
  persistentProcesses.clear();
  inFlight.clear();
}

async function runMixAndNotify(title, args, cwd) {
  // Palette commands have no stop button, so a second launch would leave two
  // `mix test` runs interleaving output with no way to tell them apart.
  if (inFlight.has(title)) {
    warn(`${title} is already running.`);
    return;
  }
  inFlight.add(title);

  console.log(`Elixir: ${title}: /usr/bin/env ${args.join(" ")} (cwd=${cwd})`);
  try {
    const result = await runProcess(args, cwd, { wait: true });
    if (result.status === 0) {
      notify("elixir-command-ok", title, "Finished successfully.");
      return;
    }
    const detail =
      (result.stderr && result.stderr.trim().split("\n").slice(-3).join("\n")) ||
      (result.stdout && result.stdout.trim().split("\n").slice(-3).join("\n")) ||
      `exited with status ${result.status}`;
    console.error(`Elixir: ${title} failed: ${detail}`);
    notify("elixir-command-fail", title, `Failed (${result.status}). See Extension Console.`);
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    console.error(`Elixir: ${title} failed to start: ${message}`);
    notify("elixir-command-fail", title, `Could not start: ${message}`);
  } finally {
    inFlight.delete(title);
  }
}

function startPersistent(title, args, cwd) {
  // Palette has no stop button and no "already running" UI. A second Observer
  // would orphan another BEAM node until deactivate. Refuse a double launch
  // while any process started under this title is still tracked.
  if (inFlight.has(title)) {
    warn(`${title} is already running. Prefer the Tasks sidebar to stop it.`);
    return;
  }
  inFlight.add(title);

  console.log(`Elixir: ${title}: /usr/bin/env ${args.join(" ")} (cwd=${cwd})`);
  console.log(
    "Elixir: For stoppable task reports, prefer the matching task in the Tasks sidebar."
  );
  runProcess(args, cwd, {
    wait: false,
    onExit: () => {
      inFlight.delete(title);
    },
  })
    .then(() => {
      notify(
        "elixir-command-started",
        title,
        "Started. Prefer the Tasks sidebar for a stoppable report UI."
      );
    })
    .catch((error) => {
      inFlight.delete(title);
      const message = error && error.message ? error.message : String(error);
      console.error(`Elixir: ${title} failed to start: ${message}`);
      notify("elixir-command-fail", title, `Could not start: ${message}`);
    });
}

function requireMixRoot(editor) {
  const root = mixRootFor(editor);
  if (!root) {
    warn("No mix.exs found in this workspace. Open a Mix project folder.");
    return null;
  }
  return root;
}

/**
 * `mix test` only accepts test files. Pointed at `lib/demo.ex` it exits
 * non-zero with "Paths given to `mix test` did not match any directory/file",
 * which reaches the user as a bare "Failed (1). See Extension Console." Check
 * up front so the message names the real problem.
 */
function requireTestFile(editor, commandName) {
  const path = editor.document.path;
  if (/_test\.exs$/.test(path)) {
    return true;
  }
  warn(
    `${commandName} needs an ExUnit test file (*_test.exs). ` +
      "Use Elixir: Test Project to run the whole suite."
  );
  return false;
}

function testAtCursor(editorArg) {
  const editor = editorFromArg(editorArg);
  if (!editor || !editor.document || !editor.document.path) {
    warn("Test at Cursor needs a saved file on disk.");
    return;
  }
  if (!requireTestFile(editor, "Test at Cursor")) {
    return;
  }
  const mixRoot = requireMixRoot(editor);
  if (!mixRoot) {
    return;
  }
  const path = editor.document.path;
  const text = editor.getTextInRange(new Range(0, editor.document.length));
  const offset = editor.selectedRange.start;
  const line = core.lineNumberAtOffset(text, offset);
  const target = core.buildMixTestTarget(path, line, mixRoot);
  return runMixAndNotify("Test at Cursor", core.buildMixTestArgs(target), mixRoot);
}

function testFile(editorArg) {
  const editor = editorFromArg(editorArg);
  if (!editor || !editor.document || !editor.document.path) {
    warn("Test File needs a saved file on disk.");
    return;
  }
  if (!requireTestFile(editor, "Test File")) {
    return;
  }
  const mixRoot = requireMixRoot(editor);
  if (!mixRoot) {
    return;
  }
  const target = core.buildMixTestTarget(editor.document.path, null, mixRoot);
  return runMixAndNotify("Test File", core.buildMixTestArgs(target), mixRoot);
}

function testProject(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const mixRoot = requireMixRoot(editor);
  if (!mixRoot) {
    return;
  }
  return runMixAndNotify("Test Project", core.buildMixTestArgs(), mixRoot);
}

/**
 * No IEx commands live here on purpose.
 *
 * Palette commands spawn with stdin ignored, so `iex -S mix` would come up as a
 * BEAM node nobody can type into — an interactive shell that is structurally
 * incapable of being interactive. Observer is different: it opens its own wx
 * window and never reads stdin, so it works exactly as advertised. IEx remains
 * available from the Tasks sidebar, where at least its output is a live report.
 */
function startObserver(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const mixRoot = requireMixRoot(editor);
  if (!mixRoot) {
    return;
  }
  startPersistent("Observer", core.buildObserverArgs(), mixRoot);
}

function openMixExs(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const mixRoot = requireMixRoot(editor);
  if (!mixRoot) {
    return;
  }
  const path = nova.path.join(mixRoot, "mix.exs");
  return nova.workspace.openFile(path);
}

function openFormatterExs(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const deps = fsDeps();
  const startDir = startDirFromEditor(editor);
  const workspaceRoot = nova.workspace.path || null;
  const formatter = core.resolveFormatterPath(startDir, workspaceRoot, deps);
  if (!formatter) {
    warn("No .formatter.exs found near the current file or workspace.");
    return;
  }
  return nova.workspace.openFile(formatter);
}

function registerCommands() {
  const disposables = new CompositeDisposable();

  disposables.add(nova.commands.register("elixir.testAtCursor", testAtCursor));
  disposables.add(nova.commands.register("elixir.testFile", testFile));
  disposables.add(nova.commands.register("elixir.testProject", testProject));
  disposables.add(nova.commands.register("elixir.startObserver", startObserver));
  disposables.add(nova.commands.register("elixir.openMixExs", openMixExs));
  disposables.add(nova.commands.register("elixir.openFormatterExs", openFormatterExs));

  return disposables;
}

module.exports = {
  registerCommands,
  disposeProcesses,
  testAtCursor,
  testFile,
  testProject,
  mixRootFor,
  runProcess,
};
