sap.ui.define([], function () {
  "use strict";

  const TEXT = { A: "Open", B: "In process", C: "Completed" };
  const STATE = { A: "Warning", B: "Information", C: "Success" };

  return {
    statusText: function (code) {
      return TEXT[code] || "Not relevant";
    },

    statusState: function (code) {
      return STATE[code] || "None";
    }
  };
});
