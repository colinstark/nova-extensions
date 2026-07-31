const { FormatOnSave } = require("./format-on-save.js");

let service = null;

exports.activate = function () {
  service = new FormatOnSave();
  service.start();
};

exports.deactivate = function () {
  if (service) {
    service.dispose();
    service = null;
  }
};
