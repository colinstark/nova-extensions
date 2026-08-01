/**
 * Mix task assistant: auto-contributes Build / Run / Test-related tasks
 * when a workspace (or open document) sits inside a Mix project.
 */

const core = require("./core.js");

const ASSISTANT_ID = "elixir.mix";

function pathExists(candidate) {
  try {
    return Boolean(nova.fs.stat(candidate));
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
    readText,
  };
}

function toolEnv() {
  let existing = null;
  try {
    if (typeof nova.environment !== "undefined" && nova.environment) {
      existing = nova.environment.PATH || nova.environment.path || null;
    }
  } catch (error) {
    // ignore
  }
  return {
    PATH: core.buildToolPath((p) => nova.path.expanduser(p), existing),
  };
}

/**
 * Prefer Mix root nearest to the active editor, else workspace root.
 */
function resolveContext() {
  const deps = fsDeps();
  let startDir = null;
  const editor = nova.workspace.activeTextEditor;
  if (editor && editor.document && editor.document.path) {
    startDir = nova.path.dirname(editor.document.path);
  }
  const workspaceRoot = nova.workspace.path || null;
  const mixRoot = core.resolveMixRoot(startDir, workspaceRoot, deps);
  if (!mixRoot) {
    // Try workspace root alone (no editor).
    const fromWorkspace = core.resolveMixRoot(workspaceRoot, workspaceRoot, deps);
    if (!fromWorkspace) {
      return null;
    }
    const caps = core.detectMixCapabilities(fromWorkspace, deps);
    return { root: fromWorkspace, phoenix: caps.phoenix, ecto: caps.ecto };
  }
  const caps = core.detectMixCapabilities(mixRoot, deps);
  return { root: mixRoot, phoenix: caps.phoenix, ecto: caps.ecto };
}

function processAction(args, cwd, matchers) {
  return new TaskProcessAction("/usr/bin/env", {
    args: args,
    cwd: cwd,
    env: toolEnv(),
    matchers: matchers || [],
  });
}

function resolvable(kind, cwd) {
  return new TaskResolvableAction({ data: { kind, cwd } });
}

function runOnlyTask(name, kind, cwd) {
  const task = new Task(name);
  task.setAction(Task.Run, resolvable(kind, cwd));
  return task;
}

function kindToArgs(kind) {
  switch (kind) {
    case "compile":
      return { args: core.buildMixCompileArgs(), matchers: core.MATCHERS_COMPILE };
    case "test":
      return { args: core.buildMixTestArgs(), matchers: core.MATCHERS_TEST };
    case "deps-get":
      return { args: core.buildMixDepsGetArgs(), matchers: [] };
    case "format-check":
      return { args: core.buildMixFormatCheckArgs(), matchers: [] };
    case "iex":
      return { args: core.buildIexArgs(), matchers: [] };
    case "iex-phoenix":
      return { args: core.buildIexPhoenixArgs(), matchers: [] };
    case "phx-server":
      return { args: core.buildPhxServerArgs(), matchers: [] };
    case "observer":
      return { args: core.buildObserverArgs(), matchers: [] };
    case "ecto-create":
      return { args: core.buildEctoCreateArgs(), matchers: core.MATCHERS_COMPILE };
    case "ecto-migrate":
      return { args: core.buildEctoMigrateArgs(), matchers: core.MATCHERS_COMPILE };
    case "ecto-rollback":
      return { args: core.buildEctoRollbackArgs(), matchers: core.MATCHERS_COMPILE };
    default:
      return null;
  }
}

class MixTaskAssistant {
  provideTasks() {
    const ctx = resolveContext();
    if (!ctx) {
      return [];
    }

    const tasks = [];
    const cwd = ctx.root;

    // Composite Mix: Build always; Run = IEx-attached Phoenix when detected.
    const mix = new Task("Mix");
    mix.setAction(Task.Build, resolvable("compile", cwd));
    if (ctx.phoenix) {
      mix.setAction(Task.Run, resolvable("iex-phoenix", cwd));
      mix.buildBeforeRunning = true;
    }
    tasks.push(mix);

    tasks.push(runOnlyTask("IEx", "iex", cwd));
    if (ctx.phoenix) {
      tasks.push(runOnlyTask("IEx + Phoenix", "iex-phoenix", cwd));
      tasks.push(runOnlyTask("Phoenix Server", "phx-server", cwd));
    }
    tasks.push(runOnlyTask("Observer", "observer", cwd));
    tasks.push(runOnlyTask("Mix Test", "test", cwd));
    tasks.push(runOnlyTask("Mix Deps Get", "deps-get", cwd));
    tasks.push(runOnlyTask("Mix Format Check", "format-check", cwd));

    if (ctx.ecto) {
      tasks.push(runOnlyTask("Ecto Create", "ecto-create", cwd));
      tasks.push(runOnlyTask("Ecto Migrate", "ecto-migrate", cwd));
      tasks.push(runOnlyTask("Ecto Rollback", "ecto-rollback", cwd));
    }

    return tasks;
  }

  resolveTaskAction(context) {
    const data = context && context.data;
    if (!data || !data.kind || !data.cwd) {
      return null;
    }
    const mapped = kindToArgs(data.kind);
    if (!mapped) {
      return null;
    }
    return processAction(mapped.args, data.cwd, mapped.matchers);
  }
}

function registerTaskAssistant() {
  const assistant = new MixTaskAssistant();
  const disposable = nova.assistants.registerTaskAssistant(assistant, {
    identifier: ASSISTANT_ID,
    name: "Elixir / Mix",
  });
  return disposable;
}

function reloadTasks() {
  try {
    nova.workspace.reloadTasks(ASSISTANT_ID);
  } catch (error) {
    // ignore if not registered yet
  }
}

module.exports = {
  ASSISTANT_ID,
  MixTaskAssistant,
  registerTaskAssistant,
  reloadTasks,
  resolveContext,
  kindToArgs,
  toolEnv,
};
