sap.ui.define([], function () {
  "use strict";

  const textOf = (message) => ((message && message.parts) || []).map((part) => part.text || "").join("");

  const latestAnswer = (result) => {
    const artifacts = (result.artifacts || []).filter((artifact) => !/^thinking-/.test(artifact.artifactId));
    const answers = artifacts.map(textOf).filter(Boolean);
    return answers.length ? answers[answers.length - 1] : textOf(result.status && result.status.message);
  };

  const parseApproval = (result) => {
    const parts = (result.status && result.status.message && result.status.message.parts) || [];
    const dataPart = parts.find((part) => part.kind === "data" && part.data);
    const request = dataPart && dataPart.data.actionRequests && dataPart.data.actionRequests[0];
    if (!request) {
      return null;
    }
    const args = request.args || {};
    const parameters = args.parameters || args.params || args.arguments || args;
    return { action: args.action || request.name, parameters: parameters };
  };

  function AgentClient(endpoint) {
    this.endpoint = endpoint;
    this.contextId = null;
  }

  AgentClient.prototype.reset = function () {
    this.contextId = null;
  };

  AgentClient.prototype.send = async function (text, taskId) {
    const message = {
      kind: "message",
      role: "user",
      messageId: crypto.randomUUID(),
      parts: [{ kind: "text", text: text }]
    };
    if (taskId) {
      message.taskId = taskId;
    }
    if (this.contextId) {
      message.contextId = this.contextId;
    }

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: crypto.randomUUID(),
        method: "message/send",
        params: { message: message }
      })
    });
    const json = await response.json();

    if (json.error) {
      return { state: "failed", text: json.error.message, limitReached: false };
    }

    const result = json.result || {};
    this.contextId = result.contextId || this.contextId;
    const state = result.status && result.status.state;
    const answer = latestAnswer(result);

    if (state === "input-required") {
      return { state: state, taskId: result.id, text: answer, approval: parseApproval(result) };
    }
    if (state === "failed" || /^Agent error:/.test(answer)) {
      return { state: "failed", text: answer, limitReached: /429|rate limit|daily free allocation/i.test(answer) };
    }
    return { state: state, text: answer };
  };

  return AgentClient;
});
