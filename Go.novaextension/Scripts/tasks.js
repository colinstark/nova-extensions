/**
 * Go task assistant: contributes Build / Run / Test tasks when a workspace
 * (or open document) sits inside a Go module.
 */

const core = require("./core.js");
const { toolEnv } = require("./env.js");

const ASSISTANT_ID = "go.module";

function pathExists(candidate) {
  try {
    return Boolean(nova.fs.stat(candidate));
  } catch (error) {
    return false;
  }
}

function isDirectory(candidate) {
  try {
    const stats = nova.fs.stat(candidate);
    return Boolean(stats && stats.isDirectory && stats.isDirectory());
  } catch (error) {
    return false;
  }
}

function readText(path) {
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
}

function fsDeps() {
  return {
    join: (...parts) => nova.path.join(...parts),
    dirname: (p) => nova.path.dirname(p),
    pathExists,
    isDirectory,
    readText,
    listdir: (p) => nova.fs.listdir(p),
  };
}

/**
 * Main-package scans, keyed by module root.
 *
 * findMainPackages recurses the module and reads a .go file per directory, and
 * Nova's task provider is synchronous — there is no async escape hatch — so on
 * a large module that I/O stalls the UI thread. provideTasks and every
 * resolveTaskAction would otherwise repeat the identical walk.
 *
 * Only the scan is cached. The choice of target depends on the active editor
 * and is recomputed every time (see core.selectRunTarget), so switching files
 * between cmd/a and cmd/b still retargets Run immediately.
 */
const mainPackageCache = new Map();

/**
 * Short enough that a newly added cmd/<name> appears without restarting Nova,
 * long enough that a burst of provideTasks calls costs one walk.
 */
const MAIN_SCAN_TTL_MS = 10000;

function mainPackagesFor(moduleRoot, deps) {
  const cached = mainPackageCache.get(moduleRoot);
  const now = Date.now();
  if (cached && now - cached.at < MAIN_SCAN_TTL_MS) {
    return cached.mains;
  }
  const mains = core.findMainPackages(moduleRoot, deps);
  mainPackageCache.set(moduleRoot, { mains, at: now });
  return mains;
}

/** Drop cached scans; called when the workspace or a go.mod/go.work changes. */
function invalidateMainPackages() {
  mainPackageCache.clear();
}

/** Directory of the active document, or null. */
function activeDir() {
  const editor = nova.workspace.activeTextEditor;
  if (editor && editor.document && editor.document.path) {
    return nova.path.dirname(editor.document.path);
  }
  return null;
}

/**
 * Prefer the module nearest the active editor, else the workspace root.
 */
function resolveContext() {
  const deps = fsDeps();
  let startDir = null;
  const editor = nova.workspace.activeTextEditor;
  if (editor && editor.document && editor.document.path) {
    startDir = nova.path.dirname(editor.document.path);
  }
  const workspaceRoot = nova.workspace.path || null;

  const moduleRoot =
    core.resolveModuleRoot(startDir, workspaceRoot, deps) ||
    core.resolveModuleRoot(workspaceRoot, workspaceRoot, deps);
  if (!moduleRoot) {
    return null;
  }
  return {
    root: moduleRoot,
    workspaceFile: core.resolveWorkspaceFile(startDir, workspaceRoot, deps),
    runTarget: core.selectRunTarget(
      mainPackagesFor(moduleRoot, deps),
      moduleRoot,
      startDir,
      deps
    ),
  };
}

function processAction(args, cwd, matchers) {
  return new TaskProcessAction("/usr/bin/env", {
    args: args,
    cwd: cwd,
    env: toolEnv(),
    matchers: matchers || [],
  });
}

/**
 * Tasks carry only their kind, never a baked-in cwd; the module root is
 * resolved in resolveTaskAction so a task launched from a different module in
 * a go.work workspace runs against that module.
 */
function resolvable(kind) {
  return new TaskResolvableAction({ data: { kind } });
}

function runOnlyTask(name, kind) {
  const task = new Task(name);
  task.setAction(Task.Run, resolvable(kind));
  return task;
}

function kindToArgs(kind, runTarget) {
  switch (kind) {
    case "build":
      return { args: core.buildGoBuildArgs(), matchers: core.MATCHERS_BUILD };
    case "run":
      return {
        args: core.buildGoRunArgs(runTarget),
        matchers: core.MATCHERS_BUILD,
      };
    case "test":
      return { args: core.buildGoTestArgs(), matchers: core.MATCHERS_TEST };
    case "vet":
      return { args: core.buildGoVetArgs(), matchers: core.MATCHERS_BUILD };
    case "mod-tidy":
      return { args: core.buildGoModTidyArgs(), matchers: [] };
    case "mod-download":
      return { args: core.buildGoModDownloadArgs(), matchers: [] };
    case "generate":
      return { args: core.buildGoGenerateArgs(), matchers: core.MATCHERS_BUILD };
    default:
      return null;
  }
}

class GoTaskAssistant {
  provideTasks() {
    const ctx = resolveContext();
    if (!ctx) {
      return [];
    }

    const tasks = [];

    // Composite Go: Build always. Run only when a main package can be
    // identified — `go run .` fails outright on the common cmd/<name> layout,
    // so offering it unconditionally means offering a broken button.
    //
    // buildBeforeRunning stays off: `go run` compiles the package itself, so
    // building first only pays for the same work twice.
    const go = new Task("Go");
    go.setAction(Task.Build, resolvable("build"));
    if (ctx.runTarget) {
      go.setAction(Task.Run, resolvable("run"));
    }
    tasks.push(go);

    tasks.push(runOnlyTask("Go Test", "test"));
    tasks.push(runOnlyTask("Go Vet", "vet"));
    tasks.push(runOnlyTask("Go Generate", "generate"));
    tasks.push(runOnlyTask("Go Mod Tidy", "mod-tidy"));
    tasks.push(runOnlyTask("Go Mod Download", "mod-download"));

    return tasks;
  }

  resolveTaskAction(context) {
    const data = context && context.data;
    if (!data || !data.kind) {
      return null;
    }
    // Resolve the module — and, for Run, the main package — now rather than
    // when the task list was built.
    const ctx = resolveContext();
    const mapped = kindToArgs(data.kind, ctx && ctx.runTarget);
    if (!mapped) {
      return null;
    }
    const cwd = (ctx && ctx.root) || data.cwd || null;
    if (!cwd) {
      return null;
    }
    if (data.kind === "run" && !(ctx && ctx.runTarget)) {
      console.error(
        "Go: no main package found in this module; nothing to run."
      );
      return null;
    }
    return processAction(mapped.args, cwd, mapped.matchers);
  }
}

function registerTaskAssistant() {
  const assistant = new GoTaskAssistant();
  return nova.assistants.registerTaskAssistant(assistant, {
    identifier: ASSISTANT_ID,
    name: "Go",
  });
}

/**
 * Best-effort task list refresh. `nova.workspace.reloadTasks` is absent from
 * some Nova 14 builds, so this may be a no-op; task actions resolve their own
 * cwd at run time precisely so correctness does not depend on it.
 */
function reloadTasks() {
  // A reload is triggered by exactly the events that can add or remove a main
  // package, so the scan cache is dropped here rather than waiting out the TTL.
  invalidateMainPackages();
  try {
    if (typeof nova.workspace.reloadTasks === "function") {
      nova.workspace.reloadTasks(ASSISTANT_ID);
    }
  } catch (error) {
    // ignore if not registered yet
  }
}

module.exports = {
  ASSISTANT_ID,
  GoTaskAssistant,
  registerTaskAssistant,
  reloadTasks,
  resolveContext,
  kindToArgs,
  invalidateMainPackages,
};
