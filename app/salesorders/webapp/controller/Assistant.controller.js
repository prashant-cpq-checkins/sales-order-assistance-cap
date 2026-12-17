sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "salesagent/model/AgentClient",
  "salesagent/model/markdown"
], function (Controller, JSONModel, AgentClient, markdown) {
  "use strict";

  const bubble = (role, html) => '<div class="bubble bubble--' + role + '">' + html + "</div>";

  return Controller.extend("salesagent.controller.Assistant", {
    onInit: function () {
      this.client = new AgentClient("/sales");
      this.pendingTaskId = null;
      this.getView().setModel(new JSONModel({ messages: [], busy: false, prompt: "" }), "chat");
      this.greet();
    },

    text: function (key, args) {
      return this.getOwnerComponent().getModel("i18n").getResourceBundle().getText(key, args);
    },

    greet: function () {
      this.addMessage({ role: "assistant", kind: "text", html: bubble("assistant", markdown.render(this.text("assistantWelcome"))) });
    },

    addMessage: function (message) {
      const model = this.getView().getModel("chat");
      model.setProperty("/messages", model.getProperty("/messages").concat([Object.assign({ decision: "" }, message)]));
      this.scrollToEnd();
    },

    scrollToEnd: function () {
      setTimeout(() => this.byId("chatPage").scrollTo(100000, 250), 60);
    },

    onNewChat: function () {
      this.client.reset();
      this.pendingTaskId = null;
      const model = this.getView().getModel("chat");
      model.setProperty("/messages", []);
      model.setProperty("/busy", false);
      this.greet();
    },

    onSuggestion: function (event) {
      this.ask(event.getSource().data("prompt"));
    },

    onSend: function () {
      const model = this.getView().getModel("chat");
      const prompt = (model.getProperty("/prompt") || "").trim();
      if (!prompt || model.getProperty("/busy")) {
        return;
      }
      model.setProperty("/prompt", "");
      this.ask(prompt);
    },

    onApprove: function (event) {
      this.decide(event, "approve", "approved", "approved");
    },

    onReject: function (event) {
      this.decide(event, "reject", "rejected", "rejected");
    },

    decide: function (event, command, decision, noteKey) {
      const model = this.getView().getModel("chat");
      const path = event.getSource().getBindingContext("chat").getPath();
      model.setProperty(path + "/decision", decision);
      this.addMessage({ role: "user", kind: "text", html: bubble("user", markdown.escapeHtml(this.text(noteKey))) });
      this.run(command, this.pendingTaskId);
    },

    ask: function (prompt) {
      this.addMessage({ role: "user", kind: "text", html: bubble("user", markdown.escapeHtml(prompt)) });
      this.run(prompt, null);
    },

    run: async function (prompt, taskId) {
      const model = this.getView().getModel("chat");
      model.setProperty("/busy", true);
      this.scrollToEnd();
      try {
        this.show(await this.client.send(prompt, taskId));
      } catch (error) {
        this.addMessage({ role: "assistant", kind: "text", html: bubble("assistant error", markdown.escapeHtml(this.text("errorGeneric"))) });
      } finally {
        model.setProperty("/busy", false);
        this.scrollToEnd();
      }
    },

    show: function (reply) {
      if (reply.state === "input-required") {
        this.pendingTaskId = reply.taskId;
        this.addMessage({ role: "assistant", kind: "approval", html: bubble("assistant approval", this.approvalHtml(reply.approval)) });
        return;
      }

      this.pendingTaskId = null;
      if (reply.state === "failed") {
        const key = reply.limitReached ? "errorLimit" : "errorGeneric";
        this.addMessage({ role: "assistant", kind: "text", html: bubble("assistant error", markdown.escapeHtml(this.text(key))) });
        return;
      }
      this.addMessage({ role: "assistant", kind: "text", html: bubble("assistant", markdown.render(reply.text)) });
    },

    approvalHtml: function (approval) {
      const parameters = (approval && approval.parameters) || {};
      const rows = [
        ["approvalCustomer", parameters.soldToParty || parameters.customer],
        ["approvalMaterial", parameters.material],
        ["approvalQuantity", parameters.quantity],
        ["approvalReference", parameters.customerReference]
      ].filter((row) => row[1] !== undefined && row[1] !== "");

      const details = rows
        .map((row) => "<tr><td>" + markdown.escapeHtml(this.text(row[0])) + "</td><td><strong>" + markdown.escapeHtml(String(row[1])) + "</strong></td></tr>")
        .join("");

      return "<p><strong>" + markdown.escapeHtml(this.text("approvalTitle")) + "</strong></p><p>" +
        markdown.escapeHtml(this.text("approvalIntro")) + "</p><table><tbody>" + details + "</tbody></table>";
    }
  });
});
