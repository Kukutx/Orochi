# Orochi (experimental)

**English** · [简体中文](README.zh-CN.md)

Orochi is a general-purpose business platform in which AI agents do the work. People and agents collaborate in the same workspace: like employees, agents have a role, a manager, permissions and a budget, wake up to work when a task is assigned to them or a message arrives, and hand high-risk operations to a person for approval. The web, desktop and mobile apps share one backend API.

The interface comes in Chinese, English and Italian. Every member picks their own language; without a choice they see that of the workspace. Another language is two more text files, no code (see [Languages](AGENTS.md#languages)).

## What it does today

- **Ready on sign-up**: registering creates a workspace with an AI chief assistant, already set up.
- **Chat**: streamed replies; the model can call platform actions directly (create tasks, assign, comment, view the team, wake colleagues, hire agents), and every operation is limited by your permissions.
- **Agent employees**: job description, reporting lines (org chart), permissions, actions that need approval, monthly budget, heartbeat interval. An agent is woken when a task is assigned to it, it receives a comment, an approval is decided or its heartbeat is due; several wake-ups within a short time are merged into one run.
- **Task collaboration**: boards, subtasks, discussion. A task assigned to an agent is claimed atomically by the scheduler, and you can watch the execution live.
- **Run history**: for each run, the reasoning, the actions called, the results, token usage and cost.
- **Approvals**: a high-risk action started by an agent (such as hiring a new agent) goes into the approval queue first; once a person approves it, it runs with the requester's identity and permissions. When the assistant is about to do such an action in chat, it lists the parameters first and you click "Execute" (执行) yourself.
- **Automation workflows**: triggered by events (such as a completed task), a schedule (cron + time zone), an external system calling a webhook URL, or manually; the steps run platform actions, dispatch a task to an agent and wait for it to finish, have the model process text, call external HTTP APIs, or wait. Conditional branches and loops over lists (nestable) are supported, data passes between steps with `{{ steps.xxx.output }}`, and steps can have run conditions. A workflow runs with the identity and permissions of whoever saved it, and a workflow built by an agent needs a person's approval.
- **Customer relationship management (CRM)**: companies, contacts, deals and follow-up records; drag cards on the sales board to move deals between stages, with customizable stages and automatic totals for open deals, the weighted forecast and the amount won this month. Companies, contacts and deals can have custom fields (text, number, date, single select, multi-select, yes/no), and companies and contacts can be bulk-imported from Excel or CSV, with problem rows flagged before the import. In chat you can simply say "move the Xinghuo Technology deal to business negotiation" or "tidy up these meeting notes and file them under Manager Wang"; changes such as a won deal can trigger automations.
- **Inventory and orders (ERP)**: products, stock across multiple warehouses, sales orders and purchase orders. Confirming a sales order reserves stock (concurrent orders cannot oversell), and it can be shipped in batches, with customer returns recorded; a purchase order can be received in batches and returned to the supplier; every shipment, receipt and return has a document and a ledger entry. Inventory cost uses the moving weighted average, and gross margin is calculated on each order; a sales order can be generated directly from a deal, and stock falling below the reorder level can trigger automations. In chat you can say "create an order of 50 W-100 for Yuanshan Construction and confirm it", "ship 20 of SO-0003 first" or "what is the gross margin this month".
- **Project management**: projects, milestones and members; once tasks belong to a project and milestone, progress, blockers and overdue items are counted automatically. The owner can be an agent, which is woken to push things forward when a task in the project is blocked or all tasks in a milestone are done. Tasks can have a start date and predecessor tasks; drag on the Gantt chart to change dates, successors shift accordingly, and scheduling conflicts and the critical path are visible at a glance. An agent does not start early while a predecessor is unfinished, and is woken to take over once it is done. In chat you can say "create a website redesign project with three milestones: design, development and launch", "integration testing has to wait until front-end development is finished" or "postpone front-end development by three days and shift the following tasks with it".
- **Business objects**: define your own for business that the built-in modules do not cover: equipment, rental orders, memberships, bookings, contracts, service tickets and so on. Start from a template or a blank one; field types are text, long text, number, date, single select, multi-select, yes/no and reference (to a company, a member, a project or another business object), and records can be numbered automatically. As soon as one is defined it has a list (filter and sort by any field), a form, permissions and automation events, and company and project pages list the records linked to them; access to content such as salaries can be restricted. In chat you can say "create an equipment register that records status, keeper and purchase date", or "mark the QTZ80 tower crane as under repair".
- **Business analytics**: the overview shows won deals, win rate, shipments, completed tasks, agent runs and AI spend with period-over-period change, plus the sales funnel, stock alerts, project progress and agent workload; free-form analysis breaks trends down by owner, company, product, project and more, and can export CSV or be saved as a report. Statistics are split into days by the workspace's time zone. In chat you can ask "how much did we win this month compared with last month" or "who completed the most tasks in the last 30 days".
- **Knowledge base and long-term memory**: upload PDF, Word, Excel, PowerPoint, web page or text files (automatically extracted into Markdown with headings and tables), or type documents in directly; they are searchable as soon as they are saved. Retrieval combines vector (pgvector) and keyword search with fused ranking, and works for Chinese. Agents can record facts and preferences they learn, and recall relevant memories and material each time they wake up; memories are shared, private to a member or private to an agent.
- **External tools and secrets**: connect external services that support MCP (GitHub, Notion, internal systems and so on) under "Integrations" (集成). Their tools appear in agents, chat and workflows alongside the built-in actions; for each service you set whether agent calls need approval, and tools can be disabled one by one. Tokens are stored encrypted as secrets and referenced in configuration as `{{ secrets.GITHUB_TOKEN }}`; no page or record shows them in plain text.
- **MCP server**: create a personal API key in the settings to connect the platform to MCP clients such as Claude Code and Claude Desktop, and look up tasks, create tasks and search the knowledge base directly, with no more than your own permissions.
- **Multi-tenancy and permissions**: one account can join several workspaces; roles grant permissions by feature, with `tasks.*` and `*` wildcards; modules can be enabled or disabled per workspace and can declare dependencies on each other (for example, ERP depends on CRM).
- **Multiple models**: Claude (official Anthropic SDK) and any OpenAI-compatible endpoint (Chinese model providers, local Ollama). Without a configured key, a built-in demo model is used automatically, so the whole flow still works.
- **Three clients**: web (Next.js), desktop (Tauri 2, packaging the static export of the web app) and mobile (Expo).

## Tech stack

| Layer | Choice |
| --- | --- |
| Backend | .NET 11, ASP.NET Core, EF Core 11 + Npgsql, PostgreSQL 19 (pgvector image), SignalR, Microsoft.Extensions.AI, Serilog |
| API contract | OpenAPI (NSwag) → generated TypeScript client `@ainative/api-client`, shared by all three clients |
| Web | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui (Radix), TanStack Query |
| Desktop | Tauri 2 (Rust), embedding the static export of the web app |
| Mobile | Expo SDK 58, Expo Router, React Native |
| Tooling | pnpm 12 workspace + Turborepo, xUnit v3 + Testcontainers |

## Quick start

Prerequisites: .NET 11 SDK, Node.js 26 and pnpm 12 (`npm install -g pnpm`; it switches to the version the repository specifies by itself), Docker. The desktop app also needs the Rust toolchain; the mobile app needs Expo Go or a development build.

```bash
pnpm install
pnpm db:up        # start PostgreSQL (docker compose)
pnpm dev:api      # http://localhost:5080, the database is migrated on startup in development, API docs at /swagger
pnpm dev:web      # http://localhost:3000
```

Open http://localhost:3000 and register, then start chatting with Xiaozhi and creating tasks.

### Configure a model

Without configuration, the demo model is used. To connect Claude, just provide a key (either way):

```bash
export ANTHROPIC_API_KEY=sk-ant-...
# or
dotnet user-secrets set "Ai:Providers:anthropic:ApiKey" "sk-ant-..." --project backend/AiNative.Api
```

To connect an OpenAI-compatible endpoint (for example local Ollama), add a provider to the configuration:

```json
"Ai": {
  "Providers": {
    "ollama": { "Kind": "openai", "BaseUrl": "http://localhost:11434/v1", "Models": ["qwen3"] }
  },
  "Pricing": { "qwen3": { "InputPerMillion": 0, "OutputPerMillion": 0 } }
}
```

Each agent can choose its own provider and model; `Ai:DefaultProvider` / `Ai:DefaultModel` set the defaults for new agents and chats.

### Configure an embedding model

Without configuration, the knowledge base uses built-in offline demo vectors (they only reflect surface similarity; keyword search is not affected). Semantic search needs an OpenAI-compatible embedding model: point it at a provider in `Ai:Providers` whose protocol is `openai`:

```json
"Ai": {
  "Providers": {
    "openai": { "Kind": "openai", "ApiKey": "sk-..." }
  },
  "Embeddings": { "Provider": "openai", "Model": "text-embedding-3-small" }
}
```

You can also use Ollama locally (for example `"Provider": "ollama", "Model": "bge-m3"`). Vectors are all stored with 1024 dimensions, and after you change the model the old vectors are rebuilt in batches in the background.

### Connect Claude Code (MCP)

Create a key in the web app under "Settings → API keys" (设置 → API 密钥); the dialog gives you the full command, which looks like this:

```bash
claude mcp add --transport http ainative http://localhost:5080/mcp --header "Authorization: Bearer ank_..."
```

The MCP server is at `/mcp` (Streamable HTTP). The tools are the platform actions, and which ones are available depends on the permissions of the member who owns the key; a read-only key only sees query tools.

### Desktop app

```bash
pnpm dev:desktop     # start the web dev server and open the desktop window
pnpm build:desktop   # static export of the web app, packaged into an installer
```

Before packaging, set the backend address with `NEXT_PUBLIC_API_URL` (written in at build time, it cannot be changed after installation); the backend's `Cors:AllowedOrigins` already includes the Tauri origins. External links open in the system browser; for the trade-offs between CSP and link interception see [apps/desktop/README.md](apps/desktop/README.md) (Chinese).

### Mobile app

```bash
cp apps/mobile/.env.example apps/mobile/.env   # for debugging on a real device, change the address to your computer's LAN IP
pnpm dev:mobile
```

The server address can be changed temporarily on the login page. Chat reads the streamed response with `expo/fetch`, and tasks and approvals refresh live over SignalR. Android release builds block plain HTTP by default, so the server must use HTTPS when you distribute the installation package.

### Production deployment

A single image serves the API, the realtime channel, the MCP server and the web workbench; add one PostgreSQL:

```bash
cd deploy
cp .env.example .env      # fill in the database password and the token signing key
docker compose up -d --build
```

Then open `http://<server>:8080`. For multiple instances add `-f docker-compose.cluster.yml` (two replicas plus nginx; instances coordinate through PostgreSQL only, no Redis needed). For the HTTPS reverse proxy, all configuration options, turning off self-registration, multiple instances, backup and upgrades see [docs/deployment.md](docs/deployment.md) (Chinese).

## Common commands

| Command | Purpose |
| --- | --- |
| `pnpm type-check` / `pnpm lint` | type check and lint of all frontend packages |
| `pnpm build` | build the web app |
| `pnpm test:api` | backend unit tests + integration tests (integration tests need Docker, or set `AINATIVE_TEST_POSTGRES` to point at an existing database) |
| `pnpm test:client` | unit tests of the shared TS client (`packages/api-client`) and the web app's pure logic (`apps/web/src/**/*.test.ts`) |
| `pnpm api:generate` | re-export OpenAPI and generate the TS client after a backend API change |

## Layout

```
backend/
  AiNative.Domain            domain model (tenants, members, roles, agents, wake-ups, runs, tasks, approvals, chat, knowledge and memory, API keys, workflows, CRM, ERP, project management, business objects, business analytics)
  AiNative.Application       use cases, permissions, platform actions, modules and events, agent runtime, workflows, chat, knowledge retrieval, CRM, ERP, project management, business objects, analytics metrics
  AiNative.Infrastructure    EF Core, scheduler, workflow engine, wake-up queue, model gateway, embeddings and hybrid search, tokens
  AiNative.Contracts         public DTOs
  AiNative.Api               HTTP controllers, SignalR, MCP server, authentication, OpenAPI
  AiNative.OpenApi.Export    exports the OpenAPI document without connecting to a database
  AiNative.UnitTests / AiNative.IntegrationTests
packages/api-client          generated TS client + streaming chat + realtime channel
apps/web                     Next.js workbench
apps/desktop                 Tauri 2 desktop app
apps/mobile                  Expo mobile app
deploy/                      production deployment example (docker compose + environment variable template); the image is built from the Dockerfile in the root
docs/                        architecture notes, deployment notes and reference projects
```

For more design details see [docs/architecture.md](docs/architecture.md) (Chinese), for deployment see [docs/deployment.md](docs/deployment.md), for the open-source projects consulted and licensing notes see [docs/references.md](docs/references.md) (Chinese), and for contribution conventions see [AGENTS.md](AGENTS.md).
