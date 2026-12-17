sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/core/Fragment",
  "sap/ui/model/Filter",
  "sap/ui/model/FilterOperator",
  "sap/ui/model/json/JSONModel",
  "salesagent/model/formatter"
], function (Controller, Fragment, Filter, FilterOperator, JSONModel, formatter) {
  "use strict";

  return Controller.extend("salesagent.controller.Orders", {
    formatter: formatter,

    onInit: function () {
      this.getView().setModel(new JSONModel({ customerName: "" }), "detail");
    },

    onFilter: function () {
      const query = this.byId("search").getValue().trim();
      const status = this.byId("statusFilter").getSelectedKey();
      const filters = [];

      if (query) {
        filters.push(new Filter({
          filters: [
            new Filter("ID", FilterOperator.Contains, query),
            new Filter("soldToParty", FilterOperator.Contains, query)
          ],
          and: false
        }));
      }
      if (status) {
        filters.push(new Filter("overallStatus", FilterOperator.EQ, status));
      }

      this.byId("ordersTable").getBinding("items").filter(filters);
    },

    onRefresh: function () {
      this.byId("ordersTable").getBinding("items").refresh();
    },

    onUpdateFinished: function (event) {
      const total = event.getParameter("total");
      const bundle = this.getOwnerComponent().getModel("i18n").getResourceBundle();
      this.byId("ordersTitle").setText(
        total ? bundle.getText("ordersTitleCount", [total]) : bundle.getText("ordersTitle")
      );
    },

    onOrderPress: async function (event) {
      const context = event.getSource().getBindingContext();
      const dialog = await this.loadDialog();
      const itemsBinding = this.byId("itemsTable").getBinding("items");

      dialog.setBindingContext(context);
      itemsBinding.filter(new Filter("salesOrder", FilterOperator.EQ, context.getProperty("ID")));
      itemsBinding.resume();
      dialog.open();

      this.loadCustomerName(context.getProperty("soldToParty"));
    },

    onCloseDetails: function () {
      this.dialog.close();
    },

    loadDialog: async function () {
      if (!this.dialog) {
        this.dialog = await Fragment.load({
          id: this.getView().getId(),
          name: "salesagent.view.OrderDetails",
          controller: this
        });
        this.getView().addDependent(this.dialog);
      }
      return this.dialog;
    },

    loadCustomerName: async function (customerId) {
      const detail = this.getView().getModel("detail");
      detail.setProperty("/customerName", "");
      try {
        const path = "/Customers('" + encodeURIComponent(customerId) + "')";
        const customer = await this.getView().getModel().bindContext(path).requestObject();
        detail.setProperty("/customerName", customer.name || customer.fullName || "");
      } catch (error) {
        detail.setProperty("/customerName", "");
      }
    }
  });
});
