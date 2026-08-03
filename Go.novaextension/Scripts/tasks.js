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
 * Backstop only. The .go watcher below is what normally keeps the cache
 * honest; this bounds the damage on a Nova build where `nova.fs.watch` is
 * unavailable, so a newly added cmd/<name> still appears without a restart.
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

/** Drop every cached scan; called when the workspace or a go.mod/go.work changes. */
function invalidateMainPackages() {
  mainPackageCache.clear();
}

/**
 * Drop only the scans that could have been affected by `path`.
 *
 * Format-on-save writes the file on every save, so the .go watcher fires
 * constantly. Clearing the whole Map each time meant every unrelated module
 * paid for a fresh recursive walk on Nova's synchronous task path — the exact
 * cost the cache exists to avoid. A .go file can only change main-package
 * membership for modules that contain it.
 */
function invalidateMainPackagesFor(path) {
  // Nova is not documented as guaranteeing an absolute path here. Anything we
  // cannot position against a cached root has to fall back to a full clear:
  // a stale Run target is a wrong command, while an extra scan is only slow.
  if (typeof path !== "string" || path.charAt(0) !== "/") {
    invalidateMainPackages();
    return;
  }
  for (const root of mainPackageCache.keys()) {
    if (core.isPathWithin(path, root)) {
      mainPackageCache.delete(root);
    }
  }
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

/**
 * Drop the cached scan whenever a .go file is added, removed, or edited.
 *
 * reloadTasks only fires on a workspace-path change or a go.mod/go.work being
 * opened — none of which happens when someone creates cmd/<name>/main.go, so
 * without this a new binary stays invisible to Run until the TTL lapses.
 * Editing a file's `package` clause changes main-package membership too, which
 * is why this watches content rather than just creation.
 *
 * `nova.fs.watch` is treated as optional for the same reason
 * `nova.workspace.reloadTasks` is: it is not present in every Nova 14 build,
 * and its absence must degrade to the TTL rather than break activation. The
 * handler only clears the Map — rescanning stays lazy, on the next use.
 */
function watchForMainPackageChanges() {
  try {
    if (nova.fs && typeof nova.fs.watch === "function") {
      return nova.fs.watch("**/*.go", (path) => {
        invalidateMainPackagesFor(path);
      });
    }
  } catch (error) {
    console.error(
      "Go: could not watch for main-package changes; " +
        "falling back to the scan TTL.",
      error
    );
  }
  return null;
}

function registerTaskAssistant() {
  const disposables = new CompositeDisposable();
  const assistant = new GoTaskAssistant();
  disposables.add(
    nova.assistants.registerTaskAssistant(assistant, {
      identifier: ASSISTANT_ID,
      name: "Go",
    })
  );
  const watcher = watchForMainPackageChanges();
  if (watcher) {
    disposables.add(watcher);
  }
  return disposables;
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
  invalidateMainPackagesFor,
};
