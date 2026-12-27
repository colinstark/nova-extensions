const { checkBloodReadiness } = require("./blood-check.js");

exports.activate = function () {
  // Non-blocking: warn once if Blood is missing or will not run.
  checkBloodReadiness().catch((error) => {
    console.error("Blood extension: readiness check failed", error);
  });
};

exports.deactivate = function () {};
