/**
 * Command-palette / menu handlers for Mix workflows.
 * Shares argv builders with the task assistant (core.js).
 */

const core = require("./core.js");
const { toolEnv, resolveContext } = require("./tasks.js");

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

/**
 * Run /usr/bin/env with discrete args; stream output to Extension Console.
 * Returns a Promise resolving to { status, stdout, stderr }.
 */
function runProcess(args, cwd, options) {
  const wait = !options || options.wait !== false;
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

    let stdout = "";
    let stderr = "";
    process.onStdout((line) => {
      stdout += line;
      console.log(line.replace(/\n$/, ""));
    });
    process.onStderr((line) => {
      stderr += line;
      console.error(line.replace(/\n$/, ""));
    });
    process.onDidExit((status) => {
      resolve({ status, stdout, stderr });
    });

    try {
      process.start();
    } catch (error) {
      reject(error);
      return;
    }

    if (!wait) {
      resolve({ status: null, stdout: "", stderr: "", process });
    }
  });
}

async function runMixAndNotify(title, args, cwd) {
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
  }
}

function startPersistent(title, args, cwd) {
  console.log(`Elixir: ${title}: /usr/bin/env ${args.join(" ")} (cwd=${cwd})`);
  console.log(
    "Elixir: For stoppable task reports, prefer the matching task in the Tasks sidebar."
  );
  runProcess(args, cwd, { wait: false })
    .then(() => {
      notify(
        "elixir-command-started",
        title,
        "Started. Prefer the Tasks sidebar for a stoppable report UI."
      );
    })
    .catch((error) => {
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

function testAtCursor(editorArg) {
  const editor = editorFromArg(editorArg);
  if (!editor || !editor.document || !editor.document.path) {
    warn("Test at Cursor needs a saved file on disk.");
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

function startIex(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const mixRoot = requireMixRoot(editor);
  if (!mixRoot) {
    return;
  }
  startPersistent("IEx", core.buildIexArgs(), mixRoot);
}

function startIexPhoenix(workspaceOrEditor) {
  const editor = editorFromArg(workspaceOrEditor);
  const mixRoot = requireMixRoot(editor);
  if (!mixRoot) {
    return;
  }
  const ctx = resolveContext();
  if (!ctx || !ctx.phoenix) {
    warn("Phoenix was not detected in this Mix project (no :phoenix dep).");
    return;
  }
  startPersistent("IEx + Phoenix", core.buildIexPhoenixArgs(), mixRoot);
}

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
  disposables.add(nova.commands.register("elixir.startIex", startIex));
  disposables.add(nova.commands.register("elixir.startIexPhoenix", startIexPhoenix));
  disposables.add(nova.commands.register("elixir.startObserver", startObserver));
  disposables.add(nova.commands.register("elixir.openMixExs", openMixExs));
  disposables.add(nova.commands.register("elixir.openFormatterExs", openFormatterExs));

  return disposables;
}

module.exports = {
  registerCommands,
  testAtCursor,
  testFile,
  testProject,
  mixRootFor,
  runProcess,
};
