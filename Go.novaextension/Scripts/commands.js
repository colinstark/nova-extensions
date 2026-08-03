/**
 * Command-palette / menu handlers for Go workflows.
 * Shares argv builders with the task assistant (core.js).
 */

const core = require("./core.js");
const { toolEnv } = require("./env.js");

/** Lines of output retained for failure notifications. */
const TAIL_LINES = 50;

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
  };
}

function moduleRootFor(editor) {
  const deps = fsDeps();
  const startDir = startDirFromEditor(editor);
  const workspaceRoot = nova.workspace.path || null;
  return (
    core.resolveModuleRoot(startDir, workspaceRoot, deps) ||
    core.resolveModuleRoot(workspaceRoot, workspaceRoot, deps)
  );
}

function requireModuleRoot(editor) {
  const root = moduleRootFor(editor);
  if (!root) {
    warn("No go.mod found in this workspace. Open a Go module folder.");
    return null;
  }
  return root;
}

/**
 * Bounded line buffer. Command output is only ever used for the last few lines
 * of a failure notification, so retaining the whole stream would grow without
 * limit on a long `go test`.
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
 * Processes started by palette commands. Retained so deactivate can terminate
 * them instead of leaving a `go test` running against a closed workspace.
 */
const runningProcesses = new Set();

/** Titles currently executing, so a command cannot be double-launched. */
const inFlight = new Set();

/** Terminate anything still running. Called from deactivate. */
function disposeProcesses() {
  for (const process of runningProcesses) {
    try {
      process.terminate();
    } catch (error) {
      // ignore
    }
  }
  runningProcesses.clear();
  inFlight.clear();
}

/**
 * Run /usr/bin/env with discrete args; stream output to the Extension Console.
 * Returns a Promise resolving to { status, stdout, stderr }.
 */
function runProcess(args, cwd) {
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
    runningProcesses.add(process);

    const stdout = createTail(TAIL_LINES);
    const stderr = createTail(TAIL_LINES);
    process.onStdout((line) => {
      stdout.push(line);
      console.log(line.replace(/\n$/, ""));
    });
    process.onStderr((line) => {
      stderr.push(line);
      console.error(line.replace(/\n$/, ""));
    });
    process.onDidExit((status) => {
      runningProcesses.delete(process);
      resolve({ status, stdout: stdout.text(), stderr: stderr.text() });
    });

    try {
      process.start();
    } catch (error) {
      runningProcesses.delete(process);
      reject(error);
    }
  });
}

async function runGoAndNotify(title, args, cwd) {
  // Palette commands have no stop button, so a second launch would leave two
  // `go test` runs interleaving output with no way to tell them apart.
  if (inFlight.has(title)) {
    warn(`${title} is already running.`);
    return;
  }
  inFlight.add(title);

  console.log(`Go: ${title}: /usr/bin/env ${args.join(" ")} (cwd=${cwd})`);
  try {
    const result = await runProcess(args, cwd);
    if (result.status === 0) {
      notify("go-command-ok", title, "Finished successfully.");
      return;
    }
    const detail =
      (result.stderr && result.stderr.trim().split("\n").slice(-3).join("\n")) ||
      (result.stdout && result.stdout.trim().split("\n").slice(-3).join("\n")) ||
      `exited with status ${result.status}`;
    console.error(`Go: ${title} failed: ${detail}`);
    notify(
      "go-command-fail",
      title,
      `Failed (${result.status}). See Extension Console.`
    );
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    console.error(`Go: ${title} failed to start: ${message}`);
    notify("go-command-fail", title, `Could not start: ${message}`);
  } finally {
    inFlight.delete(title);
  }
}

function testAtCursor(editorArg) {
  const editor = editorFromArg(editorArg);
  if (!editor || !editor.document || !editor.document.path) {
    warn("Test at Cursor needs a saved file on disk.");
    return;
  }
  const moduleRoot = requireModuleRoot(editor);
  if (!moduleRoot) {
    return;
  }

  const text = editor.getTextInRange(new Range(0, editor.document.length));
  const found = core.testFunctionAtOffset(text, editor.selectedRange.start);
  if (!found) {
    warn(
      "No Test, Benchmark, Fuzz, or Example function at or above the cursor."
    );
    return;
  }

  const pattern = core.packagePatternFor(
    editor.document.path,
    moduleRoot,
    (p) => nova.path.dirname(p)
  );
  return runGoAndNotify(
    `Test ${found.name}`,
    core.buildGoTestRunArgs(found.name, pattern),
    moduleRoot
  );
}

function testPackage(editorArg) {
  const editor = editorFromArg(editorArg);
  if (!editor || !editor.document || !editor.document.path) {
    warn("Test Package needs a saved file on disk.");
    return;
  }
  const moduleRoot = requireModuleRoot(editor);
  if (!moduleRoot) {
    return;
  }
  const pattern = core.packagePatternFor(
    editor.document.path,
    moduleRoot,
    (p) => nova.path.dirname(p)
  );
  return runGoAndNotify(
    "Test Package",
    core.buildGoTestArgs(pattern),
    moduleRoot
  );
}

function testModule(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const moduleRoot = requireModuleRoot(editor);
  if (!moduleRoot) {
    return;
  }
  return runGoAndNotify("Test Module", core.buildGoTestArgs(), moduleRoot);
}

function vetModule(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const moduleRoot = requireModuleRoot(editor);
  if (!moduleRoot) {
    return;
  }
  return runGoAndNotify("Vet Module", core.buildGoVetArgs(), moduleRoot);
}

function modTidy(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const moduleRoot = requireModuleRoot(editor);
  if (!moduleRoot) {
    return;
  }
  return runGoAndNotify("Mod Tidy", core.buildGoModTidyArgs(), moduleRoot);
}

function openGoMod(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const deps = fsDeps();
  const startDir = startDirFromEditor(editor);
  const workspaceRoot = nova.workspace.path || null;
  const modFile = core.resolveModFilePath(startDir, workspaceRoot, deps);
  if (!modFile) {
    warn("No go.mod found near the current file or workspace.");
    return;
  }
  return nova.workspace.openFile(modFile);
}

function registerCommands() {
  const disposables = new CompositeDisposable();

  disposables.add(nova.commands.register("go.testAtCursor", testAtCursor));
  disposables.add(nova.commands.register("go.testPackage", testPackage));
  disposables.add(nova.commands.register("go.testModule", testModule));
  disposables.add(nova.commands.register("go.vetModule", vetModule));
  disposables.add(nova.commands.register("go.modTidy", modTidy));
  disposables.add(nova.commands.register("go.openGoMod", openGoMod));

  return disposables;
}

module.exports = {
  registerCommands,
  disposeProcesses,
  testAtCursor,
  testPackage,
  testModule,
  moduleRootFor,
  runProcess,
};
