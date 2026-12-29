# Operations and recovery

[Wiki index](index.md) · [Factories](factories.md) · [Triage](triage.md)

**Current pilot.** The API serves the console, a separate worker processes intake and triage, and PostgreSQL retains the queue and history. Treat the installation's Git trees and credential key as part of the system.

## Which console should I open?

**Decision, 27 December 2026.** Use port 5173 for day-to-day development and keep port 3491 on the stable Docker release. Both can run together. See the [developer workflow](../../README.md#developer-workflow) and [installation guide](../../README.md#install-the-self-hosted-pilot).

| | Development | Stable |
| --- | --- | --- |
| Browser | [5173](http://127.0.0.1:5173) · tab starts with `[DEV]` | [3491](http://127.0.0.1:3491) by default |
| Application | Vite proxies to the watched API on 3490. A separate worker watches source changes. | Docker runs the API and worker from built images. |
| PostgreSQL | [Development Compose project](../../compose.dev.yaml), loopback 55439, volume `spinning-cogs-dev_pgdata` | [Installed Compose project](../../compose.yaml), internal port 5432, default external volume `spinning-cogs-postgres` |
| Local state | `.cogs/dev/`, separate local admin, `cogs-dev` cookie | `.cogs/`, installed admin, `cogs` cookie on HTTP |

Run `pnpm run dev` from the checkout. The [launcher](../../scripts/dev.sh) prepares a separate [runtime directory and key](../../scripts/setup.sh), migrates the development database and starts the services. To try the wizard, create a development admin or use **Organisation → Review setup**. Select sandbox for simulated intake or open the demo for a local trial without a model connection. Real provider settings can send data externally. Stop the foreground processes with Ctrl+C and use `pnpm run dev:db:stop` to stop just the development database.

If a source edit is missing on 3491, check 5173 first. The stable container keeps the files from its image even after a restart. Review the checkout and use the [upgrade procedure](../../README.md#install-the-self-hosted-pilot) when ready to publish. A Docker build can include uncommitted files. The two environments isolate application data and processes while sharing a source checkout.

## What is in each Docker image?

| Image | Contents and role | Supplied at runtime |
| --- | --- | --- |
| `spinning-cogs-pilot:local` | Debian Bookworm slim, Node 24, Git, CA certificates, production pnpm dependencies, built web assets, application and package source, manifests, lockfile, scripts, API contract, SDK, factory schemas and SQL migrations. The API, worker, migration job and optional relay select different commands. | Compose passes configuration and credentials to the services that need them. The API mounts factory Git trees. The API and worker use the installation key. The relay mounts the socket directory. |
| `postgres:17-alpine` | Alpine Linux, PostgreSQL 17 server and client tools. Each environment runs its own database container. | A named volume holds the database. Compose mounts the [initialisation script](../../infra/init-db.sh) and supplies credentials. |
| Existing Cloudflare connector, optional | The independently managed `cloudflared` process carries tunnel traffic. The [relay](../../scripts/tunnel.js) shares its network namespace and forwards traffic to the API socket. | The connector owns its tunnel configuration. The pilot installer does not build it. |

The [Dockerfile](../../Dockerfile) builds the web app, prunes development dependencies and copies the workspace into the runtime image. The [build context rules](../../.dockerignore) exclude the installation directory, environment files, tests, docs and the checkout's Git history. Rebuilding leaves persisted tickets, factory repositories, encrypted settings and keys in their separate stores. See the [service mounts](../../compose.yaml), [tunnel overlay](../../compose.tunnel.yaml) and [authentication and data guide](../../README.md#authentication-and-data). A shared image tag can point to a newer build than a running container.

## First run

1. On Linux or WSL with Docker Compose and OpenSSL, follow the [installation guide](../../README.md#install-the-self-hosted-pilot). The installer is `./scripts/install.sh`. The bundled console listens on loopback port 3491.
2. Create the initial administrator locally. In [organisation setup](../../README.md#organisation-setup), save details, verify an AI connection and review your choices. For a trial without a provider, use the temporary demo.
3. Deploy a factory. Create a project, assign the factory, optionally select a repository and choose the intake provider, mode, source and triggers. Run a detailed request, a vague one and a sensitive one. Compare the [triage outcomes](triage.md). A persisted sandbox shares the organisation model. The temporary demo is isolated.
4. Change intake from project settings. **Organisation → Review setup** reopens the organisation wizard.

See [project and factory assignments](factories.md#how-are-projects-assigned-to-factories) for upgrade behaviour and run history.

## Where to look when work stops

| Symptom | Check |
| --- | --- |
| Console unavailable | Container status, `/health`, then `/ready` for database connectivity |
| Console responds but work remains queued | Worker status and logs, then [delivery diagnostics](intake.md) |
| No signed deliveries | Public HTTPS route, original body and headers, selected provider, project ID and intake conflicts |
| Inference suddenly requires review | Model settings, provider access, timeout and the specific run history |

For a separate UI, use the [versioned API and SDK](../../README.md#use-a-custom-console) with session cookies and the required client header. [Authentication and data](../../README.md#authentication-and-data) describes local and Supabase sign-in. The [optional tunnel](../../README.md#optional-password-protected-docker-tunnel) has a separate browser prompt. Webhook verification still applies.

## Recovery checklist

Use the [backup and recovery procedure](../../README.md#backup-and-recovery) for exact commands. Stop writers before taking the encrypted database and factory Git archive. Retain the original master key, configuration and backup passphrase separately. Restore into a fresh, empty target and verify login, deployment history and decryption. Runtime logs follow their own retention policy.

Reserve `pnpm run db:up` for [native maintenance](../../README.md#developer-workflow). It can access the installed database and uses the same loopback port as the development database. Stop development and its database first. Avoid a second worker against installed data. The [SQLite import path](../../README.md#import-the-original-sqlite-pilot) requires the original key and an empty target before account setup.
