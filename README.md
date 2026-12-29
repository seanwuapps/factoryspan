# Spinning Cogs

One organisation, one administrator, multiple software projects and reusable factories. Each project has exactly one assigned factory. The pilot records a request, evaluates it, and stops at triage. It makes no code changes to a target project and sends no messages to the intake service.

Start with the [Spinning Cogs wiki](docs/wiki/index.md) for cross-referenced answers, current limits and design decisions. After `pnpm install --frozen-lockfile`, run `pnpm run wiki:dev` and open [the knowledge base](http://127.0.0.1:5174/). [Wiki maintenance](docs/wiki/maintenance.md) covers local search, static builds and keeping pages in sync.

## Select integrations

| Integration | Where to choose | Options |
| --- | --- | --- |
| Ticket intake | **Project settings** | [Linear](#connect-a-real-linear-team), [GitHub Issues](#connect-github-issues), or simulated tickets in a sandbox |
| Code hosting | **Project settings → Source repository** | GitHub, GitLab, or no repository |
| Runtime logs | `COGS_LOG_PROVIDER` in the installation's `.env` | `console` (default), `json` or `file` |
| [AI inference](#enable-ai-triage) | Organisation **AI inference** | Native Codex or Claude Code, OpenAI-compatible Chat Completions or Anthropic Messages |

A project can receive GitHub Issues, use a GitLab repository and share an Anthropic triage model. Each project chooses its intake provider, mode, source and credentials. Each live Linear workspace and team pair or GitHub Issues repository can feed only one project at a time. Set a new signing secret when changing the live source.

**Repository scope.** [Connect GitHub or GitLab](#repository-access) to select an authorized public or private repository. You can also enter a public HTTPS or SSH remote, including a nested GitLab group, or leave it blank. Saving a project checks the selected repository, using anonymous metadata for public URLs. Triage uses ticket text only. The pilot never clones the project or pushes changes. Factory definitions retain their own local Git history.

**Runtime logs.** Restart native services or recreate the Compose services after changing the setting. Use `json` for a collector reading stdout and stderr, or `file` to append JSON Lines to `.cogs/logs/runtime.jsonl`. File rotation and retention are operator-managed. A write failure falls back to structured console output. Ticket history and webhook deliveries remain in PostgreSQL.

See the [connector architecture decision](docs/connector-strategy.md) for the registry design and rollout priorities. The [adapter guide](docs/providers.md) covers adding integrations to the current pilot.

Start with the [Linear intake plan](docs/intake-plan.md) for live verification results and the handoff to triage.

See the [AI inference and triage handoff](docs/ai-inference-plan.md) for live checks still to run, the Open Factory Spec gap and the proposed implementation sequence.

The [next-phase infrastructure plan](docs/infrastructure-plan.md) covers repository connections, read-only code access, self-hosted runners and isolated workspaces.

The [planning and delivery TODO list](docs/delivery-plan.md) tracks future work on planning, coding, builds, pull requests and releases.

## Install the self-hosted pilot

Use Linux or WSL with Docker Compose v2 or newer and OpenSSL. Run from the checkout as the operating system user who will manage the installation. No host Node installation or separate database service is needed for Docker deployment.

```sh
./scripts/install.sh
```

Open [Spinning Cogs](http://127.0.0.1:3491) on the host. Set up the single admin on a trusted machine before granting access to others. The Docker deployment disables sample workspaces. **Sandbox projects created by the admin persist** like live projects.

- **Create account** sets the only local administrator on first use. Complete [organisation setup](#organisation-setup) to unlock **New factory**.
- **Test run** inserts a simulated event directly at intake using the first selected trigger. Try the default request, a request without details, and a billing request. Open each ticket to inspect the timestamps and pinned revision, supply context, or record a review decision. Test runs never contact the intake service, even on a live project.
- **Factory settings** controls the workflow name and review policy. **Commit and redeploy** applies a new revision to future work across all assigned projects. **Deployments** shows generated source files.
- **Project settings** controls the assigned factory, source repository, intake connection and triggers. **Factory history** shows each saved project version and its assignment. Open a ticket to see its project version, repository and original workflow revision.

The installer creates random local credentials with restricted permissions, provisions the external Docker volume `spinning-cogs-postgres`, builds the application, waits for PostgreSQL 17 and applies versioned Drizzle migrations. The migration container exits on success. Hono and a separate triage worker start only when migrations pass. The API image serves the built GUI by default. Only the console port is published on loopback. The database runs on the Compose network. The application connects as the non-superuser owner of its own database.

- Check `docker compose ps`, [liveness](http://127.0.0.1:3491/health) and [database readiness](http://127.0.0.1:3491/ready). Check the worker separately with `docker compose logs worker`.
- `docker compose down` removes containers and leaves the external database volume intact. Preserve the entire private `.cogs` directory when changing checkouts, especially `master.key`, `runtime.env`, `postgres.env` and the Git repositories in `factories/`. Use the same host user and volume when reinstalling. Keep secrets out of Git.
- For an upgrade, stop writes, take a backup, update the checkout and rerun the installer. Review migrations before applying them. PostgreSQL major version upgrades require a separate migration.
- The root `.env` file is optional. See [.env.example](.env.example) for host port, HTTPS, credentials and headless mode. Use a separate volume and project name for each unrelated installation. Never attach two PostgreSQL servers to one data volume.

### Organisation setup

The console returns the admin to the first unfinished step after a refresh or sign-in. Upgraded organisations keep their factories and saved inference settings and complete the wizard once. The isolated demo is exempt.

1. Save the organisation name and optional description.
2. Connect an AI provider for triage. A short prompt verifies the connection before you save it for all factories.
3. Review the choices and select **Finish setup**.

Open the organisation name in the sidebar to manage shared repository accounts. Manage the shared model under **AI inference**. Configure ticket intake in each project's settings.

To revisit the wizard, select **Organisation → Review setup**. **Return to workspace** exits without saving the current form. Changes from earlier steps have already been saved. If a required setting goes missing after setup, a banner links to the affected step and **New factory** takes you there. Existing factories and history remain accessible. If your previous AI connection was paused, test and save it before resuming automatic triage.

### Projects and assignments

Deploy a **New factory** with a name and triage policy. Select **New project**, give the software project a name, choose one assigned factory and optionally [connect a source repository](#repository-access). New projects start in sandbox mode. Choose the intake provider, mode, ticket source and triggers, then select **Create project**. For a sandbox, enter a sample team key such as ENG. For live Linear, enter a read-only API key and the webhook signing secret. Feature development, defect resolution and release belong to the same delivery workflow. Only intake and triage run today.

Each project has its own webhook, queue history and settings. Saving the project creates a version. Intake pins that version and the factory revision when it accepts a delivery or simulation. Reassigning the project or deploying a new revision leaves queued work and earlier runs intact.

**Upgrades.** After backing up, apply migrations before starting the new API and worker. Migration 0006 creates a project for each existing factory using its UUID to keep installed webhook URLs and encrypted credentials valid. Each old deployment supplies the matching project configuration for its historical work. An old organisation repository is available for explicit selection in project settings until adopted. If several migrated projects use the same live source, their webhooks pause. Change the source or switch the extra projects to sandbox. Migration 0007 records an event key for new deliveries to recognise replays before processing. Migration 0008 removes the obsolete organisation intake default. Existing projects retain their saved intake settings and credentials, and new live projects supply their own credentials.

On the **Runs** tab, select **Group by ticket** to see the latest matching run per ticket. Expand a ticket to open individual runs. Search, status and trigger filters apply before grouping.

### Repository access

Account connections are optional. Register each provider you need, using the exact console origin you open in the browser. For example, the default installation uses `http://127.0.0.1:3491`, development uses `http://127.0.0.1:5173` and a hosted console uses its HTTPS origin. Keep the hostname and port consistent. A webhook-only route cannot receive OAuth callbacks. Preserve the Host header through a reverse proxy and exclude callback query strings from access logs.

| Provider | Callback URL example | API environment variables |
| --- | --- | --- |
| GitHub App | `http://127.0.0.1:3491/api/repository/callback/github` | `COGS_GITHUB_APP_SLUG`, `COGS_GITHUB_CLIENT_ID`, `COGS_GITHUB_CLIENT_SECRET` |
| GitLab.com | `http://127.0.0.1:3491/api/repository/callback/gitlab` | `COGS_GITLAB_CLIENT_ID`, `COGS_GITLAB_CLIENT_SECRET` |

- **GitHub.** [Register a GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app) with read-only **Contents** and **Metadata**, no webhooks and expiring user tokens. Leave **Request user authorization (OAuth) during installation** off. Enter the slug from `github.com/apps/<slug>`, the client ID and a generated client secret. This flow uses [user access tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app). No App private key is required.
- **GitLab.** [Register a confidential application](https://docs.gitlab.com/integration/oauth_provider/) with `read_api` and `read_repository`. Use the application ID and secret. These scopes allow API and repository reads across the user's accessible projects. The picker lists [member projects](https://docs.gitlab.com/api/projects/#list-all-projects). Use a restricted account if necessary.

Set the variables in the private root `.env` for installation or `.cogs/dev/.env` for development. Rerun the installer for an upgrade, or restart development with `pnpm run dev` so migrations and server configuration take effect. Keep client secrets out of browser settings and Git.

1. In **Organisation → Repository accounts** or **Project settings → Source repository**, select **Connect GitHub** or **Connect GitLab**. Allow the authorization window and approve access within ten minutes.
2. For GitHub, follow **Install GitHub App or change access**, choose the account and grant access to selected repositories. Return and click **Refresh**. Only [installations and repositories available to the signed-in user](https://docs.github.com/en/rest/apps/installations) appear. Organisation policy may require administrator approval.
3. In the project, choose an **Authorized repository**, then **Test repository access**. The API checks membership, repository ID, path and a readable default branch again when saving the project. Initialise an empty repository first. **Clear selection** returns to the optional public URL field.

Each host has one shared account per organisation. Authorization uses [PKCE](https://docs.gitlab.com/api/oauth2/) and single-use state bound to the signed-in admin. The server encrypts access and refresh tokens with the installation key in PostgreSQL. It rotates them on demand. Reconnecting replaces the shared credentials. **Disconnect** removes them and attempts provider revocation. If revocation fails, remove access in the provider's application settings. Uninstall the GitHub App separately to remove its installation. Existing projects retain their repository IDs. Reconnect or clear the selection before saving those projects again.

### Developer workflow

Use [5173](http://127.0.0.1:5173) for active development and [3491](http://127.0.0.1:3491) for the stable Docker deployment. Both can run at the same time. In Linux or WSL, use Node 24.13 or newer, Git, pnpm 11.3.0, Docker Compose and OpenSSL. Install dependencies with `pnpm install --frozen-lockfile` on a fresh checkout, then start development from the project root.

```sh
pnpm run dev
```

The [development launcher](scripts/dev.sh) starts the [development database](compose.dev.yaml) on loopback port 55439, applies migrations and runs Vite, the API on 3490 and a worker. Vite refreshes the console when you edit it. Node watches the API and worker for changes. Look for **[DEV]** in the tab title and **Development** below the brand. Create a separate local admin on first use. Connections you configure here can still contact real providers.

Development uses Compose project `spinning-cogs-dev`, volume `spinning-cogs-dev_pgdata`, cookie `cogs-dev` and a separate key, credentials, logs and factory repositories under `.cogs/dev/`. The launcher keeps the installation's root `.env` and inherited database settings out of the Node processes. Ctrl+C stops the development processes. Run `pnpm run dev:db:stop` to stop the database and retain its data. Restart with `pnpm run dev`.

The stable console serves files built into the application image. Editing source, running `pnpm run build` locally or restarting a container leaves that image unchanged. To publish a tested version, follow the [upgrade procedure](#install-the-self-hosted-pilot). Review the checkout first because the [Docker build](Dockerfile) includes local changes in its [build context](.dockerignore).

**Native maintenance** uses the installation configuration. `pnpm run db:up` can expose the installed database on the same port as development through [the native override](compose.native.yaml). Stop development and its database before using that path. Stop installed writers before maintenance. For a separate native instance, set `DATABASE_URL` to a dedicated database with permission to create schemas. The bundled installer uses its own PostgreSQL service.

- **Explore demo factory** opens a shared, temporary sample workspace isolated from the real database. It has no external provider access. Sign out via the sidebar to return to setup. The demo resets when the API restarts.

- `pnpm run check` type-checks the API and SDK consumer, validates OpenAPI, checks generated files, runs integration tests and builds the GUI. Tests start a disposable PostgreSQL container unless `TEST_DATABASE_URL` points to a dedicated test database.
- `pnpm run test:compose` after setup builds and tests the release in an isolated project. It exercises container recreation and encrypted restore. It needs GnuPG, tar and Bash.
- `pnpm run db:generate` creates a new migration from the Drizzle schema. Review SQL before committing it. Keep foreign key targets unqualified so isolated schemas resolve their own tables. `pnpm run db:migrate` applies outstanding migrations using the configured native connection.

### Import the original SQLite pilot

Do this before first account setup. Stop the old API, preserve the source SQLite files, the matching key and Git repositories under `.cogs/`, and use an empty target database. Run `pnpm install --frozen-lockfile`, `pnpm run db:up` and then `pnpm run db:import` from WSL. The importer opens `.cogs/pilot.sqlite` read-only. It verifies encrypted credentials and preserves ticket IDs, run history, scheduled steps, passwords and deployments in a single transaction. An occupied target or invalid key aborts the import. Start the normal installation after verifying counts. No automatic import runs on startup.

## Use a custom console

Set `SERVE_CONSOLE=false` and rerun the installer for API-only serving. The GUI and API are separate workspaces. Use a same-origin proxy for `/api/v1/*` and preserve Host. Requests require the `X-Cogs: 1` header, a session cookie after login, and JSON for POST bodies. The older `/api/*` paths remain aliases.

- [Interactive Swagger UI](http://127.0.0.1:3491/docs) uses local assets and the current browser session.
- [OpenAPI document](http://127.0.0.1:3491/openapi.json) and [checked-in contract](packages/contracts/openapi.json) describe the public operations. The HTTPS deployment uses a secure cookie name.
- The React app uses [@cogs/sdk](packages/sdk), generated from the same Zod contracts. Run `pnpm run sdk:generate` after changes. Run `pnpm --filter @cogs/sdk pack` to create a local installable package for a separate TypeScript project.

```ts
import { createSdk } from "@cogs/sdk"

const api = createSdk()
const session = await api.session()
if (session.email) {
  const { factories, runs } = await api.state()
  console.log(factories.length, runs.length)
}
```

| Method and path | Purpose |
| --- | --- |
| GET /api/v1/session | Discover provider, first-use setup and current session |
| POST /api/v1/login | Submit email and password, with setup set to true only for initial local registration |
| POST /api/v1/logout | End the session |
| GET /api/v1/state | Read organisation, projects, assignment history, factories, deployments, webhook diagnostics, runs and their histories |
| POST /api/v1/org | Save organisation name and description |
| POST /api/v1/org/inference | Confirm the existing inference settings with `{"inference":"saved"}` |
| POST /api/v1/org/complete | Finish setup before creating a factory. Use `{"inference":"saved"}` with saved settings |
| POST /api/v1/inference/harnesses | Discover supported CLIs and check sign-in on the API host without a model call |
| POST /api/v1/inference/codex/status | Check the original configured or bundled Codex login |
| POST /api/v1/inference/test | Test without saving. For live progress, use `sdk.streamTestInference(input)` or request `application/x-ndjson`. The final event is `result` or `error` |
| POST /api/v1/inference | Save the connection. Include the latest streamed `testId` to reuse a successful test once for unchanged settings in this session. Without it, saving runs a test. Omit `enabled` or set it to `true` |
| POST /api/v1/inference/remove | Remove the encrypted settings. New tickets require review until reconnected |
| POST /api/v1/test | Validate project settings and test Linear access when applicable |
| GET /api/v1/repository/accounts | List configured code hosts and connected account names |
| POST /api/v1/repository/authorize | Start account authorization for a `codeForge` |
| POST /api/v1/repository/callback | Complete the browser callback using the original admin session |
| POST /api/v1/repository/list | List authorized repositories with an optional pagination cursor |
| POST /api/v1/repository/disconnect | Remove saved credentials and attempt token revocation |
| POST /api/v1/repository/test | Verify public metadata or authorized access with `repositoryId`, and return the default branch |
| POST /api/v1/deploy | Deploy a workflow with id, name and optional reviewAll. Supply the current revision for updates |
| POST /api/v1/projects | Save a project with id, name, factory ID in `factory`, intake settings and optional repository. Supply its current `version` for updates |
| GET /api/v1/deployments/:revision | Read the generated source files |
| POST /api/v1/deliveries/retry | Requeue one failed delivery by numeric `id` |
| POST /api/v1/simulate | Submit project id, title and description |
| POST /api/v1/decision | Submit numeric run id, action and note |

## Optional password-protected Docker tunnel

For a single-operator pilot using an existing Docker `cloudflared` container, configure a public hostname with service `http://localhost:3491`. Leave the Host header unchanged and use HTTPS in the browser. Complete local admin setup before enabling public access.

In WSL or Linux, add the following to the root `.env`, substituting your own hostname and connector container name. Leave `PUBLIC_URL` unset.

```dotenv
COMPOSE_FILE=compose.yaml:compose.tunnel.yaml
TUNNEL_HOST=console.example.org
TUNNEL_CONTAINER=cloudflared-account2
```

```sh
umask 077
mkdir -p .cogs/socket
test -s .cogs/tunnel-password || openssl rand -hex 16 > .cogs/tunnel-password
./scripts/install.sh
```

The first browser prompt uses username **cogs** and the password from the private file `.cogs/tunnel-password`. Then use the normal console account. The loopback console on the host retains its original login. Browsers can cache HTTP Basic credentials after console sign-out. Close the private browsing session on a shared machine.

The relay listens only on the connector’s loopback interfaces and forwards requests over a Unix socket to a separate authenticated listener. It needs no tunnel token, database credentials or access to the Compose network. Only POSTs to supported project webhook paths skip the browser prompt. Each provider must supply a valid signature. If you replace the connector container, recreate the relay with `docker compose up -d --no-deps --force-recreate relay`. Stop public access with `docker compose stop relay`.

## Connect GitHub Issues

1. In **New project**, choose **GitHub Issues** and **Live connection**. Enter the issues repository as `owner/repository`. Select issue creation, addition of an exact label, or both. A GitHub API token is unnecessary.
2. Generate a unique signing secret for this project (for example with `openssl rand -hex 32`). Enter it in the project, save and expose only `POST /hooks/github/<project-id>` through HTTPS. Preserve the raw body and headers.
3. In the issues repository's webhook settings, add the HTTPS URL, select `application/json`, enter the same secret and subscribe to [Issues events](https://docs.github.com/en/webhooks/webhook-events-and-payloads#issues). Open **Connection** to inspect the signed ping, then open or label an issue to exercise the trigger.
4. The receiver checks [GitHub's SHA-256 signature](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries) and the signed repository name. It uses delivery IDs and issue IDs or signed label payload hashes for deduplication. GitHub has no Linear-style signed timestamp check. Keep the secret private and rotate it on both sides if exposed. Comments and pull requests are ignored.

## Connect a real Linear team

For a credential-free trial, choose **Sandbox**. A live project uses a personal API key to read team data and a separate webhook signing secret to verify incoming events. Keep the project form open while working in Linear so the callback path stays the same.

### Get a Linear API key

1. In Spinning Cogs, choose **New project → Live connection**. Enter a project name and the prefix of a Linear issue ID as the team key. For example, use `ENG` for `ENG-123`.
2. Switch to the intended Linear workspace. Open [Settings → Account → Security & Access](https://linear.app/settings/account/security) and find the API section. If key creation is unavailable, ask a workspace admin to check **Settings → Administration → API → Member API keys**.
3. Create a personal API key named for this project, such as `Spinning Cogs ENG`. Grant only **Read** and restrict the key to the selected team. Copy it directly into **Linear API key**. Keep credentials out of chat, issue descriptions and source files. See [Linear’s permissions guide](https://linear.app/docs/api-and-webhooks).
4. Select one or more triggers and enter the exact label name if needed. Click **Test Linear access**. Confirm the returned account, workspace and team. The test also checks that any label can be uniquely resolved. You can do this before the webhook is ready.

### Get a webhook signing secret

1. Expose only `POST /hooks/linear/<project-id>` via a public HTTPS reverse proxy to 127.0.0.1:3491 (3490 in development). Preserve the request bytes, content type and Linear headers. Set `HOOK_ORIGIN` to the external HTTPS origin before starting the console to display full callback URLs. If the form shows only a path, prepend your public HTTPS origin. Linear cannot reach localhost.
2. As a Linear workspace admin, open [Settings → Administration → API](https://linear.app/settings/api) and choose **New webhook**. Paste the full HTTPS URL, select the same team and subscribe to **Issues** and **Comments**. See [Linear’s webhook guide](https://linear.app/developers/webhooks).
3. Copy the signing secret from that webhook into **Webhook signing secret** in Spinning Cogs. Select **Create project** and make sure the webhook is enabled in Linear.
4. In Linear create an issue, post a threaded reply, or add the selected label to an existing issue, depending on the trigger. Check **Connection → Last verified webhook** for a signed delivery and **Runs** for the matching ticket. A top-level comment or an unrelated edit does not trigger a run. If changing teams, update the webhook subscription too.

To rotate a key, open **Project settings**, enter the replacement key, test access and select **Save project**. Revoke the old key in Linear after confirming the new one works. Leave unchanged credential fields blank.

The app validates HMAC-SHA256 on the raw body and a 60-second signed timestamp window. Keep the host clock synchronised. Label updates compare prior and current labels. Workspace and team IDs constrain routing. The API records each verified delivery in PostgreSQL before acknowledging it. For matching events it stores the required request fields encrypted with the installation key. The worker fetches parent issues for replies using credentials captured at intake and checks the team against the pinned project version. A successful ticket, run and delivery outcome commit together. The queue discards encrypted content after a run, duplicate or ignored event. Ticket details remain in the normal run history.

### Inspect and retry deliveries

Open **Connection → Webhook deliveries** for the latest 20 deliveries per project and any older unresolved failures. The log starts with the delivery queue migration. **Last verified webhook** includes ignored events from the configured workspace. An ignored row explains the filter. A repeated delivery ID increments the original row’s counter. A new delivery ID for an already processed event links to its existing run. A distinct matching event on the same issue starts a new run.

If a parent lookup fails, the worker retries after 5 seconds and then 30 seconds. An interrupted claim can be reclaimed after 30 seconds. After three attempts, check the connection, team access and parent issue, then choose **Retry delivery**. This starts another bounded attempt cycle on the same encrypted request and original revision. Only failed rows can be requeued. Duplicate checks still apply. The pilot cannot recover events Linear never delivered or sync unrelated edits.

## Enable AI triage

AI is required for triage. The organisation admin can open **AI inference** in the sidebar. Settings apply to all factories, including simulated runs. The demo workspace cannot call providers.

### Native CLI discovery

Use a trusted private host. Run the API and worker with the same CLI installations and signed-in profile. All factories share that account's usage limits. The installed Docker services have separate homes and do not inherit desktop sign-ins.

1. Choose **AI inference → Native CLI · Auto-detect**. The API checks the bundled Codex, the optional `COGS_CODEX_BIN`, and Codex and Claude Code on its PATH, including Windows executables visible from WSL. It combines duplicate paths. Discovery sends no ticket and makes no model call.
2. The form selects a single ready CLI automatically. If several are ready, choose one. Signed-out, incompatible or unavailable entries cannot be selected. Use **Check again** after installing, updating or signing in. A saved choice stays selected even if it becomes unavailable. A failed assessment goes to manual review without trying another CLI.
3. For Codex, sign in with ChatGPT as the backend user. Run `pnpm --filter @cogs/connectors exec codex login` for the bundled CLI or `codex.exe login` for Windows. For [device login](https://developers.openai.com/codex/auth#login-on-headless-devices), add `--device-auth`. For [Claude Code](https://code.claude.com/docs/en/cli-reference), use `claude auth login` with a Claude subscription. Older versions without safe mode and session controls require an update.
4. Choose a **Model** and **Thinking level** from the selected CLI. Changing models resets the level to the model’s advertised default or **CLI default**. CLI default leaves the choice to the harness. If a model offers no levels, the control is disabled. Use **Check again** to refresh the list. If a saved option disappears, choose a replacement before saving.
5. **Test connection** asks the model to reply with `OK`. Once it succeeds, **Save and continue** uses that result if the settings are unchanged. The CLI manages authentication. Removing the connection leaves the CLI signed in. Existing Codex-only settings retain the original configured or bundled CLI until edited.
6. To exercise the Codex path independently, run `pnpm run test:codex` (or `COGS_CODEX_BIN=codex.exe pnpm run test:codex` from WSL). The [opt-in test](tests/codex.live.js) uses an isolated PostgreSQL schema and two real calls, one for setup and one for a sandbox project with mandatory factory review. Set `COGS_TEST_MODEL` to try a different model. The regular test suite uses a CLI fixture.

The [Codex harness](packages/connectors/codex.js) uses the [app server](https://developers.openai.com/codex/app-server) with an ephemeral, tool-free thread and checks the experimental isolation flag before sending a ticket. The [Claude Code harness](packages/connectors/claude.js) runs in print mode with tools, MCP configuration and session persistence disabled. Both start in an empty directory and share local assessment validation. Model selection is organisation-wide.

### Hosted API keys

1. Create a project key in your hosted provider’s dashboard. Limit it to the required model and apply a spending cap where available. Use a trusted service approved to receive your organisation’s ticket data.
2. Enter its HTTPS API base URL (for example `https://api.example.com/v1`), model ID and API key. Select **OpenAI-compatible** for Chat Completions with JSON mode (`/chat/completions`) or **Anthropic Messages** for the [Messages API](https://platform.claude.com/docs/en/api/messages/create) (`https://api.anthropic.com/v1` plus `/messages`). Both require a model that returns a JSON object. Only public DNS names are accepted and redirects are refused.

### Test and manage either connection

1. **Test connection** sends `Reply with exactly OK.` and shows live progress, the reply and elapsed time. Expand **CLI events** for details. The test checks that the selected model responds. It sends no ticket or repository data, leaves settings unchanged and does not test structured triage output. After a successful test, **Save and continue** in setup and **Save** in settings reuse that result without a second model call. Editing the connection restores **Test, save and continue** or **Test and save**. Each test uses subscription allowance or API credits. The previous settings remain active on failure.
2. Start a test run or trigger an intake event. Open the ticket to inspect the model, recommendation, rationale, follow-up questions and token count when available. **Add context** reruns the assessment with your additional details. **Rerun triage** deliberately reopens an existing ticket, retaining its history and original factory revision. Saving settings never sends a backlog of completed tickets automatically.
3. **Remove connection** deletes the encrypted settings from the active database. Until a provider is reconnected, tickets go to manual review and new projects and factories cannot be created. Revoke retired keys at the provider. Changing a hosted provider or endpoint requires entering a key again.

The worker uses the [Vercel AI SDK](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data) for OpenAI-compatible models and direct HTTPS for Anthropic. It sends a fixed triage prompt and only the title, description, triggering comment and added context. Keep secrets out of these fields. Model calls have no tools or codebase access. The model output is untrusted and validated locally. The worker releases database locks before inference, with a 30-second request deadline and a 60-second claim. Provider failures, invalid results and abandoned claims go to manual review without an automatic worker retry. Removing a connection cannot recall requests already sent.

The organisation settings and any API key are encrypted together using the existing credential vault. The API returns the provider, URL, model, enabled flag and any selected harness ID and thinking level. The API and worker must use the same master key. History records the provider hostname or selected CLI, model, explicit thinking level, outcome and reasons. Keep database and backups private. Full inference auditing and spend controls are future work.

## Intake and triage

[FigJam pilot section](https://www.figma.com/board/HSCUYBk8HsvVGqc6uK4tu6/?node-id=39-536) · [Factory 1 reference](https://www.figma.com/board/HSCUYBk8HsvVGqc6uK4tu6/?node-id=14-2195)

```mermaid
flowchart TD
  A[Intake webhook] --> B{Provider authentication valid?}
  B -->|No| C[Reject delivery]
  B -->|Yes| Q[Record delivery and acknowledge]
  Q --> D{New event matching source and trigger?}
  D -->|No| E[Record filter or duplicate without a new run]
  D -->|Yes| F[Save ticket and start run at Git revision]
  S[Simulated ticket] --> F
  F --> G[Apply factory rules and classify scope]
  G --> L[Assess ticket with the organisation model]
  L -->|Invalid or unavailable| K[Admin review]
  L -->|Valid assessment| H{Enough context?}
  H -->|No| I[Request details]
  I -->|Add context| G
  I -->|Decline with reason| N[Declined]
  H -->|Yes| J{Sensitive or mandatory review?}
  J -->|No| M[Accepted]
  J -->|Yes| K
  K -->|Add context| G
  K -->|Accept with reason| M
  K -->|Decline with reason| N
  M --> O[Keep history and stop before planning]
  N --> O
```

The [video’s intake discussion](https://www.youtube.com/watch?v=RiaTyJ2POVo&t=119s) informed early risk routing and the option to pause or decline. Its [intake record](https://www.youtube.com/watch?v=RiaTyJ2POVo&t=556s) informed the affected areas and decision history. A benchmark flag records candidates only.

The local rules require 24 characters of combined description, reply and additional context. AI can ask for more detail even when this threshold is met. A sensitive keyword, high model risk, model review recommendation or mandatory review policy prevents automatic acceptance. Use **Require human review for every ticket** for a stricter trial. Assessment ends at triage. The worker exposes intake for about two seconds and waits another 3.5 seconds before assessment. Pending steps resume after restart. The UI polls every 1.8 seconds.

## Code and versioning

| Workspace | Responsibility |
| --- | --- |
| apps/web | React console, onboarding, run history, workflow and deployment inspection |
| apps/api | TypeScript Hono routes, sessions and separate PostgreSQL worker |
| packages/database | Drizzle schema, migrations, transactions and import |
| packages/contracts | Shared request schemas and OpenAPI generation |
| packages/sdk | Generated client and TypeScript declarations |
| packages/connectors | Authentication, intake, repository metadata, inference, logging and credential vault |
| packages/factory | Open Factory source generation, validation, Git deployment and rules |

Each factory has a local Git repository at `.cogs/factories/<id>` in the installation or `.cogs/dev/factories/<id>` in development. Deployments validate and commit `factory.yaml` and a foreman worker. Project settings supply webhook configuration and trigger filters. The database stores the activated revision and its files. There is no remote push. Use the settings editor for changes. Manual edits in generated directories are overwritten on redeployment.

The runtime implements the generated intake and triage subset of [Warp Open Factory Spec 0.2.0](https://github.com/warpdotdev/open-factory-spec/blob/131a6e04ef01c287967a0470a55a9cf48b05b907/SPEC.md). The upstream schemas and MIT license are vendored under `packages/factory/schemas`. AJV checks the generated documents against the JSON Schema 2020-12 files. The runtime reads the pinned project trigger filters and generated `x-spinning-cogs` policy, and checks the supported stage path. The local worker model ID is `spinning-cogs-rules-v1`. Arbitrary external blueprints, runners, hooks, imported workers and prompts are outside this pilot. [OpenAI Symphony](https://github.com/openai/symphony/blob/main/SPEC.md) is another option for issue-driven agent orchestration when implementation is in scope.

## Authentication and data

- The auth provider contract in `packages/connectors` supplies name, setup state and login. Local passwords use salted scrypt. To use [Supabase](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), provision an email/password account and set `AUTH_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and the authorised user's UUID in `SUPABASE_ADMIN_ID`. Only that ID can sign in. No service-role key is needed. Sessions use HTTP-only SameSite cookies and expire after an hour or API restart.
- The console binds to loopback. For a proxied HTTPS console use the built app, preserve Host and set `PUBLIC_URL`, Supabase and an external key. The demo is disabled for this mode. The pilot is intended for a single trusted operator.
- API keys and signing secrets are encrypted together using AES-256-GCM with a random nonce and the project ID as authenticated data. They never enter generated files or API responses. The fallback key lives at `.cogs/master.key` with mode 0600. For live trials keep the key outside the data directory. Generate it with `openssl rand -base64 32` before deployment and inject it as `COGS_MASTER_KEY`. When migrating from local storage preserve the original 32 bytes in base64. Replacing the key without re-encrypting makes existing credentials unreadable.
- Ticket text, history and settings are plaintext in PostgreSQL. Protect the host, database volume and backup media. The pilot uses a single application role and in-memory sessions. It does not provide multi-user access control or high availability.
- Scheduled steps live in the runs table. Workers claim due rows with `FOR UPDATE SKIP LOCKED` and commit each batch with the next due timestamps. A failed transaction leaves its work available for retry. Session loss does not clear pending work.

### Get the optional Supabase sign-in credentials

Local sign-in needs no external key. To switch to Supabase, use the deployment’s private `.env` file.

1. In the [Supabase dashboard](https://supabase.com/dashboard), open your project and choose **Connect**. Copy the project URL into `SUPABASE_URL` and the publishable key (`sb_publishable_…`) into `SUPABASE_PUBLISHABLE_KEY`. You can also find it under [Settings → API Keys](https://supabase.com/docs/guides/getting-started/api-keys). Avoid secret and service-role keys for this login flow.
2. Under [Authentication → Users](https://supabase.com/docs/guides/auth/managing-user-data), create or select the admin’s email/password account and copy its user UUID into `SUPABASE_ADMIN_ID`.
3. Set `AUTH_PROVIDER=supabase`, rerun `./scripts/install.sh` and sign in with that account. This changes the sign-in provider only. Factory data stays in the bundled PostgreSQL database.

## Backup and recovery

Use Bash, GnuPG and tar. These are on-demand offline backups. The archive contains a PostgreSQL custom-format dump and the factory Git repositories. Retain the **original master key** and backup passphrase separately in secure storage. The scripts exclude both, the PostgreSQL passwords, configuration and demo schemas. Use a strong passphrase in a private file outside the repository. Run from the project root and stop any native processes first.

```sh
export COGS_BACKUP_PASSPHRASE_FILE=/secure/cogs-backup-passphrase
docker compose stop api worker
./scripts/backup.sh /secure/cogs-$(date +%Y%m%d-%H%M%S).tar.gpg
docker compose start api worker
```

Copy the encrypted file off the host. Verify recovery periodically. Restore only trusted archives into a fresh checkout and an empty database. Use a separate project and data volume for recovery drills. Restore the original `.cogs/master.key` or configure its equivalent as `COGS_MASTER_KEY` before starting the API. Set the passphrase environment variable as above.

```sh
./scripts/setup.sh
docker volume create spinning-cogs-postgres
docker compose up -d --wait db
./scripts/restore.sh /secure/backup.tar.gpg
./scripts/install.sh
```

The restore script refuses an occupied schema or factory directory. Verify login, deployment history and credential decryption after recovery. Backup scheduling, retention, continuous WAL archiving and off-host replication remain operator responsibilities.
