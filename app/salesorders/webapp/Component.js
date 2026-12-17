sap.ui.define(["sap/ui/core/UIComponent", "sap/ui/Device", "sap/ui/model/json/JSONModel"], function (UIComponent, Device, JSONModel) {
  "use strict";

  return UIComponent.extend("salesagent.Component", {
    metadata: {
      manifest: "json",
      interfaces: ["sap.ui.core.IAsyncContentCreation"]
    },

    init: function () {
      UIComponent.prototype.init.apply(this, arguments);
      const device = new JSONModel(Device);
      device.setDefaultBindingMode("OneWay");
      this.setModel(device, "device");
    },

    getContentDensityClass: function () {
      return Device.support.touch ? "sapUiSizeCozy" : "sapUiSizeCompact";
    }
  });
});
