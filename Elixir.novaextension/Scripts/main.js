const { FormatOnSave } = require("./format-on-save.js");
const { checkExpertReadiness } = require("./expert-check.js");
const { registerTaskAssistant, reloadTasks } = require("./tasks.js");
const { registerCommands, disposeProcesses } = require("./commands.js");

let formatService = null;
let disposables = null;

exports.activate = function () {
  disposables = new CompositeDisposable();

  formatService = new FormatOnSave();
  formatService.start();

  disposables.add(registerTaskAssistant());
  disposables.add(registerCommands());

  // Ask Nova to rebuild the task list when the workspace path changes or a
  // mix.exs is opened. `nova.workspace.reloadTasks` is not present in every
  // Nova 14 build, so reloadTasks() is best-effort — which is why each task
  // resolves its own cwd at run time rather than trusting the list to be
  // fresh (see tasks.js).
  disposables.add(
    nova.workspace.onDidChangePath(() => {
      reloadTasks();
    })
  );
  disposables.add(
    nova.workspace.onDidOpenTextDocument((document) => {
      if (document && document.path && /mix\.exs$/.test(document.path)) {
        reloadTasks();
      }
    })
  );

  // Non-blocking: warn once if Expert is missing from common install paths.
  checkExpertReadiness().catch((error) => {
    console.error("Elixir extension: Expert readiness check failed", error);
  });
};

exports.deactivate = function () {
  if (formatService) {
    formatService.dispose();
    formatService = null;
  }
  disposeProcesses();
  if (disposables) {
    disposables.dispose();
    disposables = null;
  }
};
