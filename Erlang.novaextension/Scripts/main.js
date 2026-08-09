const { checkElpReadiness } = require("./elp-check.js");

exports.activate = function () {
  // Non-blocking: warn once if ELP is missing from common install paths.
  checkElpReadiness().catch((error) => {
    console.error("Erlang extension: ELP readiness check failed", error);
  });
};

exports.deactivate = function () {};
