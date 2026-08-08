/**
 * Mix task assistant: auto-contributes Build / Run / Test-related tasks
 * when a workspace (or open document) sits inside a Mix project.
 */

const core = require("./core.js");
const { toolEnv } = require("./env.js");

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

/**
 * Tasks carry only their kind, never a baked-in cwd.
 *
 * The Mix root is resolved in resolveTaskAction instead, i.e. at run time, so
 * a task launched while an umbrella's `apps/b` is focused runs against `apps/b`
 * even though the task list was built while `apps/a` was open. Nova offers no
 * way to force the task list to be rebuilt on editor changes, so resolving
 * late is what keeps the cwd honest.
 */
function resolvable(kind) {
  return new TaskResolvableAction({ data: { kind } });
}

function runOnlyTask(name, kind) {
  const task = new Task(name);
  task.setAction(Task.Run, resolvable(kind));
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
    // Deliberately matcher-less. `mix format --check-formatted` prints the
    // offending paths on their own lines — ANSI-coloured even off a TTY — and
    // the line numbers only in the diff body underneath, so file and line
    // cannot be captured by any single-line pattern. Associating them needs
    // Nova's multiline matcher form, whose semantics are unverified here.
    // Read the Extension Console for this one; do not add a matcher that
    // reports every unformatted file at line 1.
    case "format-check":
      return { args: core.buildMixFormatCheckArgs(), matchers: [] };
    // IEx, Phoenix, and Observer all compile the project on boot and print the
    // same diagnostics `mix compile` does, so they get the compile matchers
    // too — otherwise an identical error is clickable from Build and silent
    // from Run.
    case "iex":
      return { args: core.buildIexArgs(), matchers: core.MATCHERS_COMPILE };
    case "iex-phoenix":
      return {
        args: core.buildIexPhoenixArgs(),
        matchers: core.MATCHERS_COMPILE,
      };
    case "phx-server":
      return {
        args: core.buildPhxServerArgs(),
        matchers: core.MATCHERS_COMPILE,
      };
    case "observer":
      return { args: core.buildObserverArgs(), matchers: core.MATCHERS_COMPILE };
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

    // Composite Mix: Build always; Run = IEx-attached Phoenix when detected.
    //
    // buildBeforeRunning stays off: `iex -S mix phx.server` compiles the
    // project on boot, so running `mix compile` first only pays for the same
    // work twice and doubles the time to a usable server. The Go assistant
    // declines it for `go run` for exactly this reason.
    const mix = new Task("Mix");
    mix.setAction(Task.Build, resolvable("compile"));
    if (ctx.phoenix) {
      mix.setAction(Task.Run, resolvable("iex-phoenix"));
    }
    tasks.push(mix);

    tasks.push(runOnlyTask("IEx", "iex"));
    if (ctx.phoenix) {
      tasks.push(runOnlyTask("IEx + Phoenix", "iex-phoenix"));
      tasks.push(runOnlyTask("Phoenix Server", "phx-server"));
    }
    tasks.push(runOnlyTask("Observer", "observer"));
    tasks.push(runOnlyTask("Mix Test", "test"));
    tasks.push(runOnlyTask("Mix Deps Get", "deps-get"));
    tasks.push(runOnlyTask("Mix Format Check", "format-check"));

    if (ctx.ecto) {
      tasks.push(runOnlyTask("Ecto Create", "ecto-create"));
      tasks.push(runOnlyTask("Ecto Migrate", "ecto-migrate"));
      tasks.push(runOnlyTask("Ecto Rollback", "ecto-rollback"));
    }

    return tasks;
  }

  resolveTaskAction(context) {
    const data = context && context.data;
    if (!data || !data.kind) {
      return null;
    }
    const mapped = kindToArgs(data.kind);
    if (!mapped) {
      return null;
    }
    // Resolve the Mix root now, not when the task list was built.
    const ctx = resolveContext();
    const cwd = (ctx && ctx.root) || data.cwd || null;
    if (!cwd) {
      return null;
    }
    return processAction(mapped.args, cwd, mapped.matchers);
  }
}

/**
 * Reload the task list when mix.exs changes so Phoenix/Ecto tasks appear
 * without a workspace restart. Capability detection reads mix.exs text and
 * deps/, and provideTasks only runs when Nova rebuilds the list — opening a
 * file used to be the only trigger.
 *
 * `nova.fs.watch` is optional on some Nova 14 builds; absence degrades to the
 * existing open/path-change reloads rather than breaking activation.
 */
function watchForMixProjectChanges() {
  try {
    if (nova.fs && typeof nova.fs.watch === "function") {
      return nova.fs.watch("**/mix.exs", () => {
        reloadTasks();
      });
    }
  } catch (error) {
    console.error(
      "Elixir: could not watch mix.exs for task-list updates.",
      error
    );
  }
  return null;
}

function registerTaskAssistant() {
  const disposables = new CompositeDisposable();
  const assistant = new MixTaskAssistant();
  disposables.add(
    nova.assistants.registerTaskAssistant(assistant, {
      identifier: ASSISTANT_ID,
      name: "Elixir / Mix",
    })
  );
  const watcher = watchForMixProjectChanges();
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
  MixTaskAssistant,
  registerTaskAssistant,
  reloadTasks,
  resolveContext,
  kindToArgs,
};
