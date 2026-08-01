const { FormatOnSave } = require("./format-on-save.js");
const { checkExpertReadiness } = require("./expert-check.js");

let service = null;

exports.activate = function () {
  service = new FormatOnSave();
  service.start();
  // Non-blocking: warn once if Expert is missing from common install paths.
  checkExpertReadiness().catch((error) => {
    console.error("Elixir extension: Expert readiness check failed", error);
  });
};

exports.deactivate = function () {
  if (service) {
    service.dispose();
    service = null;
  }
};
