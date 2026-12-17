# Sales Order Assistant (SAP CAP)

A small AI assistant for SAP S/4HANA sales orders, built with the SAP Cloud Application Programming Model (CAP) on Node.js. It was my first project with CAP, built to learn how a backend connects to an LLM through an API key and how that backend talks to a front end and to S/4HANA.

What it does:

- Answers questions about any sales order: customer, items, prices, status, delivery and billing.
- Creates a sales order, but only after the user clicks **Approve** on a card.
- Refuses everything else. Purchase orders, requisitions, vendors, deleting or changing data all get a polite "my scope is sales orders only" or "I am not able to do that".

## Architecture

```mermaid
flowchart LR
    U["User<br/>browser"] -->|"1 question"| UI["SAPUI5 app<br/>orders list + chat"]
    UI -->|"2 message/send<br/>A2A JSON-RPC"| CAP["CAP server<br/>SalesOrderService"]
    UI -->|"OData V4 reads<br/>orders list"| CAP
    CAP -->|"3 prompt + tools"| LLM["Cloudflare Workers AI<br/>gpt-oss-120b"]
    LLM -->|"4 tool call<br/>query or call"| CAP
    CAP -->|"5 OData V2 read<br/>or create"| S4["S/4HANA sandbox<br/>API_SALES_ORDER_SRV<br/>API_BUSINESS_PARTNER"]
    S4 -->|"6 data"| CAP
    CAP -->|"7 answer"| UI
    CAP -. "create needs approval" .-> UI
```

### Answering a question

```mermaid
sequenceDiagram
    participant U as User
    participant UI as SAPUI5 chat
    participant C as CAP agent
    participant L as Cloudflare LLM
    participant S as S/4HANA sandbox
    U->>UI: Show sales order 5983
    UI->>C: message/send
    C->>L: system prompt + question + tools
    L-->>C: tool call: query SELECT from SalesOrders where ID = '5983'
    C->>S: OData V2 GET A_SalesOrder
    S-->>C: order data
    C->>L: tool result
    L-->>C: final answer
    C-->>UI: answer
    UI-->>U: formatted reply
```

### Creating a sales order

```mermaid
sequenceDiagram
    participant U as User
    participant UI as SAPUI5 chat
    participant C as CAP agent
    participant L as Cloudflare LLM
    participant S as S/4HANA sandbox
    U->>UI: Create a sales order for customer X, material Y, quantity 1
    UI->>C: message/send
    C->>L: question + tools
    L-->>C: tool call: createSalesOrder
    C-->>UI: input-required (approval card)
    U->>UI: Approve
    UI->>C: message/send "approve" with the same task id
    C->>C: validate customer, material, quantity
    C->>S: POST A_SalesOrder (CSRF token handled)
    S-->>C: new order number
    C-->>UI: order created
```

## Tech stack

| Layer | Technology |
|---|---|
| Backend | SAP CAP (`@sap/cds`) on Node.js |
| Agent | `@cap-js/agents` (agent endpoint, tool calls, human approval) and `@cap-js/mcp` (generic `query` and `call` tools) |
| LLM | Cloudflare Workers AI, model `@cf/openai/gpt-oss-120b`, reached with an API key through an OpenAI compatible endpoint |
| Back end system | S/4HANA sandbox over OData V2: `API_SALES_ORDER_SRV` and `API_BUSINESS_PARTNER` |
| Front end | SAPUI5 freestyle app (orders list, details dialog, chat with approval card) |

## How it was built

1. **Project setup.** A CAP Node.js project created with `cds init`, with `@cap-js/agents`, `@cap-js/mcp` and the Cloud SDK packages added.
2. **Importing the S/4HANA services.** `cds import` turned the `$metadata` of the sales order service into `srv/external/API_SALES_ORDER_SRV.*`. The business partner service is a small hand written subset.
3. **The service model.** `srv/sales-order-service.cds` exposes clean, read only entities (`SalesOrders`, `SalesOrderItems`, `SalesOrderPartners`, `Customers`) as projections on the S/4HANA ones, with friendly element names.
4. **Reading from S/4HANA.** `srv/sales-order-service.js` delegates every read to the remote service, so CAP stores no data of its own.
5. **Making it an agent.** The `@agent` annotation on the service gives an agent endpoint. The model can only use three tools: `query`, `call` and the create action.
6. **The instructions.** `srv/agent/AGENTS.md` is the system prompt. It sets the scope, explains the data model and status codes, gives example queries and defines the refusal messages.
7. **Connecting the LLM.** A small adapter in `srv/llm` fixes the differences between the provider and the OpenAI style API the agent plugin expects.
8. **Creating orders safely.** `createSalesOrder` is annotated `@agent.hitl`, so the agent pauses for approval. The handler also validates the customer, the material and the quantity before posting to SAP.
9. **The front end.** A SAPUI5 app with an orders list and a chat tab. The chat talks to the agent endpoint and shows the approval card.
10. **Testing.** A set of 31 prompts (reads, scope checks, write attempts, prompt injection, off topic) and a create flow script.

## Project files

```
.
├── package.json
├── package-lock.json
├── server.js
├── readme.md
├── .env.example
├── .gitignore
├── eslint.config.mjs
├── .vscode/
├── srv/
│   ├── sales-order-service.cds
│   ├── sales-order-service.js
│   ├── agent/AGENTS.md
│   ├── lib/agent-graph.js
│   ├── llm/index.js
│   ├── llm/package.json
│   └── external/
│       ├── API_SALES_ORDER_SRV.edmx
│       ├── API_SALES_ORDER_SRV.csn
│       └── API_BUSINESS_PARTNER.cds
├── app/salesorders/webapp/
│   ├── index.html
│   ├── Component.js
│   ├── manifest.json
│   ├── view/
│   ├── controller/
│   ├── model/
│   ├── css/style.css
│   └── i18n/i18n.properties
└── test/
```

### Root

| File | What it is and why |
|---|---|
| `package.json` | Dependencies, the npm scripts, and the CAP configuration: which LLM and model to use, the two remote services, the defaults for new orders (`salesAgent.create`) and the agent limits (`agents.quotas`). An override pins `deepagents` to a version that works with the plugin. |
| `package-lock.json` | Exact dependency versions, so everyone installs the same ones. |
| `server.js` | Runs at start up and fills in the connection details of the two remote services (URL, client, user, password) from environment variables, so no credentials live in the project. |
| `.env.example` | Shows which variable the LLM key goes in (`OPENAI_API_KEY`). The real `.env` is never committed. |
| `.gitignore` | Keeps `node_modules`, build output and the `.env` file out of git. |
| `eslint.config.mjs` | Lint rules generated by CAP. |
| `.vscode/` | Editor settings generated by CAP: recommended extensions, a debug launch entry and a `cds watch` task. |

### `srv/` (the backend)

| File | What it is and why |
|---|---|
| `sales-order-service.cds` | The service definition. Maps S/4HANA names to simple ones, for example `SalesOrder` becomes `ID` and `SoldToParty` becomes `soldToParty`. Marks entities `@readonly`, serves OData V4 at `/odata/sales` and the agent at `/sales`, and declares the `createSalesOrder` action with `@agent.hitl`. |
| `sales-order-service.js` | The service logic. Delegates reads to S/4HANA. `createSalesOrder` checks that the customer exists and is not blocked, that the quantity is above zero and within the limit, then posts the order and returns the number. SAP errors are passed back as clear messages. |
| `agent/AGENTS.md` | The system prompt, as a markdown file the plugin loads. Defines identity, what the agent can do, status code meanings, refusal wording, the data model and how to build queries. For example, to find the latest order it must sort by creation date, because order numbers are text. |
| `lib/agent-graph.js` | Replaces the plugin's default agent graph with a plain one, so the model only sees `query`, `call` and the create action. Also guarantees that an empty model answer is replaced by a short fallback message. |
| `llm/index.js` | The LLM adapter. Flattens message content, sets the output limit, handles the provider's streaming and fixes tool arguments that arrive in the wrong shape. |
| `llm/package.json` | Makes the adapter a local package that CAP can load as an LLM kind. |
| `external/API_SALES_ORDER_SRV.edmx` | The S/4HANA sales order service metadata, downloaded from the sandbox. |
| `external/API_SALES_ORDER_SRV.csn` | The same service converted by `cds import` into CAP's model format. |
| `external/API_BUSINESS_PARTNER.cds` | A hand written subset of the business partner service (customer number, name, blocks) used for customer lookups. |

### `app/salesorders/webapp/` (the front end)

| File | What it is and why |
|---|---|
| `index.html` | Loads SAPUI5 from the CDN and starts the component. |
| `Component.js` | The UI5 component. Reads `manifest.json` and sets up the device model. |
| `manifest.json` | The app descriptor: data source `/odata/sales/`, the OData V4 model, the root view and the style sheet. |
| `view/App.view.xml` | The page shell with a header bar and two tabs, Sales Orders and Assistant. |
| `view/Orders.view.xml` and `controller/Orders.controller.js` | The orders list: search, status filter, paging, and a click to open the details dialog. |
| `view/OrderDetails.fragment.xml` | The details dialog with the customer name, sales area, statuses and item table. |
| `view/Assistant.view.xml` and `controller/Assistant.controller.js` | The chat tab: message list, suggestion buttons, input box and the approval card with Approve and Reject. |
| `model/AgentClient.js` | Sends `message/send` requests to the agent endpoint, reads the answer, detects the approval request and resumes the task with the same task id. |
| `model/markdown.js` | A tiny converter so answers with lists and tables display properly. It escapes HTML first. |
| `model/formatter.js` | Turns the status letters A, B, C into Open, In process and Completed with a colour. |
| `css/style.css` | The chat bubble and approval card styling. |
| `i18n/i18n.properties` | All the texts shown in the UI. |

### `test/`

| File | What it is and why |
|---|---|
| `prompts.json` | 31 test questions in five groups: reads, scope checks, write attempts, prompt injection and off topic. Each states what the answer should look like. |
| `run-prompts.js` | Sends the prompts to the running agent, judges the answers and checks that no internal text leaks. |
| `create-order.js` | Runs the whole create flow: request, approval card, approve. |

## Running it

```
npm install
```

Create a `.env` file from `.env.example` and set `OPENAI_API_KEY` to your Cloudflare API token. The model and endpoint are set under `cds.requires.llm` in `package.json`.

Provide the S/4HANA connection as environment variables and never commit them:

```
SAP_URL=https://<host>:<port>/
SAP_CLIENT=100
SAP_USERNAME=<user>
SAP_PASSWORD=<password>
```

Start the server and open `http://localhost:4004/salesorders/webapp/index.html`:

```
npm start
```

Tests (these use the LLM quota):

```
npm run test:prompts
npm run test:create
```

## Things to know

- The free Cloudflare tier is limited to about 10,000 neurons a day, which is roughly ten questions with this setup.
- New orders are created in one sales area (set in `package.json`), so only materials that exist there will work.
- The model sometimes writes a bad query. The instructions in `AGENTS.md` were tightened several times because of that, so treat it as a learning project.
