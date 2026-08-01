const { FormatOnSave } = require("./format-on-save.js");
const { checkExpertReadiness } = require("./expert-check.js");
const { registerTaskAssistant, reloadTasks } = require("./tasks.js");
const { registerCommands } = require("./commands.js");

let formatService = null;
let disposables = null;

exports.activate = function () {
  disposables = new CompositeDisposable();

  formatService = new FormatOnSave();
  formatService.start();

  disposables.add(registerTaskAssistant());
  disposables.add(registerCommands());

  // Reload Mix tasks when the workspace path changes or mix.exs is opened.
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
  if (disposables) {
    disposables.dispose();
    disposables = null;
  }
};
