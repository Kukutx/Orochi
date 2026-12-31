# Development conventions

This file is for the people and AI coding assistants working in this repository. For what the project is and a quick start see [README.md](README.md); for the overall design see [docs/architecture.md](docs/architecture.md).

## Principles

- Code, comments and identifiers are in English, and so is everything on GitHub, whatever language the conversation is in: branch names, commit messages, pull request titles and bodies, reviews, comments. Texts people read in the product are never written in the code, see [Languages](#languages).
- The product is called Orochi. The `AiNative` code prefix, the `@ainative` packages, the token issuer and the app identifiers are neutral and do not follow the product name. The name itself stands in `PlatformInfo.cs` (backend), `apps/web/src/lib/config.ts`, `apps/mobile/app.json`, `apps/desktop/src-tauri/tauri.conf.json` and the documents.
- The front page is `README.md` in English with `README.zh-CN.md` in Chinese: a change to one goes into the other.
- Use the latest stable versions of dependencies. Mobile is the exception: React, React Native and the like follow the versions the Expo SDK pins (add native dependencies with `expo install`).
- `@open-mercato/enterprise` is commercially licensed: do not read or copy it. Projects with restrictive licences (AGPL/GPL or extra terms) such as dify and twenty are design references only; do not copy their code (see [docs/references.md](docs/references.md)).

## Common commands

```bash
pnpm install
pnpm db:up                 # PostgreSQL
pnpm dev:api               # backend, http://localhost:5080
pnpm dev:web               # web, http://localhost:3000
pnpm type-check && pnpm lint
pnpm test:api              # all backend tests
pnpm test:client           # unit tests of the shared TS client and of the web's pure logic (node:test)
pnpm api:generate          # regenerate the TS client after an API change
pnpm i18n:generate         # regenerate the typed text keys after changing packages/i18n/messages
pnpm i18n:check            # missing, unknown and unused texts, and texts left in the code
```

To run one test project: `dotnet test --project backend/AiNative.IntegrationTests/AiNative.IntegrationTests.csproj`. Integration tests start PostgreSQL with Testcontainers by default; to use an existing database, point `AINATIVE_TEST_POSTGRES` at it (the tests create a separate database for each test case).

Adding an EF migration:

```bash
cd backend
dotnet ef migrations add <Name> --project AiNative.Infrastructure --startup-project AiNative.Api --output-dir Persistence/Migrations
```

## Backend layers

Dependency direction: `Api → Application → Domain`, `Infrastructure → Application`; `Contracts` holds only public DTOs.

- **Domain**: entities and invariants. No dependency on EF, and no external state read other than the clock. Tenant data implements `ITenantScoped`.
- **Application**: use cases are `ICommand<T>` / `IQuery<T>` plus handlers; handlers are registered automatically by convention. Requests declare their permission with `[RequireFeature("tasks.manage")]`, and the pipeline runs in order: permission and module check → FluentValidation → logging → transaction (wraps writes only; follow-up actions registered on the way, such as realtime notifications and wake-up signals, run only after a successful commit).
- **Infrastructure**: implementations such as EF Core, the scheduler, the wake-up queue and the model gateway.
- **Api**: controllers only route and bind, and send requests with `SendAsync`; every error becomes a ProblemDetails with a `code`.

Conventions:

- Handlers do not call `SaveChanges` to commit; the transaction pipeline does. Code that must run outside the transaction uses `UnitOfWork.RunAsync`.
- A new entity gets `CreatedAt` and the current tenant as soon as it is tracked, so a DTO returned before saving is accurate too.
- Concurrency-sensitive writes use conditional updates (`ExecuteUpdate` + a state condition) or database locks, never read-then-write.
- All JSON goes through `PlatformJson`: camelCase, enums serialized as snake_case strings, nulls omitted, Chinese characters not escaped.

## Adding a business capability

The platform's units of extension are **modules** (`IPlatformModule`) and **actions** (`IPlatformAction`).

1. Declare the feature permissions in the module (`FeatureDefinition`); permission keys look like `crm.contacts.view`.
2. Write the command/query and its handler, annotated with `[RequireFeature]`.
3. For a capability that agents or chat should use, write a `PlatformAction<TInput, TOutput>`: `Key` looks like `crm.create_contact`; `Description` is written for the model (what it does, when to use it, what to watch out for); the input type generates its JSON Schema automatically. High-risk actions set `ApprovalPolicy.RequiredForAgents`: agents need an approval, and in chat the member confirms the call before it runs.
4. When a business change should be able to trigger workflows, declare a `PlatformEventDefinition` in the module's `Events` (key like `crm.contact_created`; `Description` spells out the payload fields), and call `IPlatformEvents.PublishAsync` in the handler of the write (the payload is built lazily by a delegate and committed in the same transaction as the business change).
5. Classes in a registered assembly are picked up by scanning; for a separate assembly use `services.AddPlatformModuleAssembly(assembly)`.
6. Add tests: at least one each for permissions, tenant isolation and the key state transitions.
7. When there is a UI, update the clients: a new realtime entity type (the constant passed to `IChangeFeed.Publish` in the handler) must be registered, with the queries it invalidates, in `RealtimeEntity` in `packages/api-client/src/realtime.ts`, in the web's `apps/web/src/lib/query-keys.ts` (`invalidationMap`) and in the mobile app's `apps/mobile/src/lib/realtime.ts`, otherwise the UI does not refresh by itself; a new top-level page is registered in `apps/web/src/components/app/navigation.ts` together with the permission key needed to open it.

One action definition serves the UI (`/api/actions`), agent tool calls, chat, workflow steps and the MCP server (`/mcp`) at the same time; permissions and approval are checked once at the call entry point, so do not reimplement them in each place.

## API and frontend

- After a backend API change, run `pnpm api:generate` and commit `packages/api-client/openapi.json` and `src/generated.ts`. Do not hand-edit generated files.
- The frontend reaches the backend only through `@ainative/api-client` (the web ESLint config forbids using `fetch` directly outside `lib/api.ts`).
- Streaming chat uses SSE (`streamChat`) and entity changes use SignalR (`RealtimeClient`); the frontend invalidates and refetches TanStack Query data from these; do not poll.
- Web detail pages use query parameters (`/tasks/view?id=`) so that the `NEXT_OUTPUT=export` static export can be loaded by Tauri directly; components that use `useSearchParams` must be wrapped in `<Suspense>`.
- UI components live in `apps/web/src/components/ui` (shadcn); business components go in `features/<domain>`.

## Languages

The product speaks Chinese, English and Italian. A language is two files with the same name, `packages/i18n/messages/<language>.json` for the web, desktop and mobile apps and `backend/AiNative.Domain/Localization/Messages/<language>.json` for the server; adding one needs no code change, only `pnpm i18n:generate`.

- Texts are ICU MessageFormat under `area.key`. Put whole sentences in the files, with parameters and plurals inside them; never join sentences from pieces in the code, the order of the words differs by language.
- Apps: `t('area.key', { name })`, `rich(...)` when an element stands inside the sentence, and `formatNumber`, `formatDay`, `formatDateTime` for numbers and dates. Call them while drawing or in an event handler, not once while a module loads: a module constant holds a getter (`get label() { return t('…'); }`).
- Server: `L("area.key", ("name", value))`. In validators use `WithMessage(_ => L("…"))`, because validators are built once and used for everybody.
- A text that is stored for everybody in a workspace (a note on a stock movement, why an agent woke up) is in the language of the workspace, whoever clicked: `db.SharedTextAsync(...)`. Everything else follows the reader.
- Never keep the result of `L(...)` in a static field: it stays in the language of whoever came first.
- What members typed is never translated. What only the model reads (action descriptions, prompts) stays in one language: a prompt that changed with the reader would lose the prompt cache.
- Write each language the way a native product says it, not word for word, and look at long labels at phone width.
- `packages/i18n/tools/pending.json` lists the folders whose texts still stand in the code. It only gets shorter.

## Checks

CI runs the backend build and tests (`pnpm test:api`), `pnpm i18n:check`, `pnpm type-check`, `pnpm lint`, `pnpm test:client` and the web build on every PR; locally run the parts your change touches.

When you change the `Dockerfile`, static page hosting or startup configuration, run `docker build -t ainative-platform .` locally once, then bring up a stack with `deploy/docker-compose.yml` and confirm the pages open (see [docs/deployment.md](docs/deployment.md)).

When you change the desktop app, run `pnpm --filter @ainative/desktop check` once on a machine with Rust (that is `cargo check`; the desktop app has no TS code, so it takes no part in type-check and lint and is checked separately in CI); when you change the mobile app, run `pnpm --filter @ainative/mobile bundle:check` to confirm the Android bundle builds.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
