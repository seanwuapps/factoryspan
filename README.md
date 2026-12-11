# SpinningCogs

SpinningCogs runs software work from a Linear issue to an OpenCode session and, when enabled, a draft GitHub pull request. It runs outside the target repository. The receiver stores run state in SQLite, and the local CLI and web API read the same run list.

## Set up the receiver

You need Node.js 24.2 or later, Git, and OpenCode V2. Node runs the TypeScript source directly from the checkout. No build step or runtime npm dependencies are required.

1. Create a private local config file:

   ```sh
   umask 077
   cp -i .env.example .env
   ```

2. Set `SPINNINGCOGS_REPO_DIR` to the absolute path of the Git checkout you want to work on. This is the target, separate from the checkout that runs SpinningCogs. Put `templates/opencode/agents/linear-intake.md` and `linear-implement.md` in `.opencode/agents/` in the target repo, if it does not already have them. Commit the agent files there. Run worktrees start from the target checkout's `HEAD`.

3. Set the Linear workspace, team, human operator, agent assignee, and In Progress status IDs. Set `LINEAR_WEBHOOK_SECRET` to the webhook signing secret. The receiver accepts a run when the configured operator moves or assigns an existing issue so it newly meets both the status and assignee conditions.

4. Set the connection details for the password-protected OpenCode V2 server on `127.0.0.1`. Configure its global `linear-agent` MCP connection with the Linear agent account. The two agents and connected MCP must be available in new worktrees. The run model defaults to GPT-6.2 Sol with high thinking. The approval model uses the same model with low thinking. See `.env.example` for overrides.

5. Check the target checkout and OpenCode authentication, then start the receiver:

   ```sh
   node --env-file=.env bin/spinningcogs.mjs serve --check
   node --env-file=.env bin/spinningcogs.mjs serve
   ```

6. Point Linear's webhook at `/webhooks/linear` on a stable HTTPS endpoint. Forward that path only to the loopback receiver on port `3490` by default. Enable Issue events and, if using Linear comment follow-up, Issue comment events. Start with a simple question on a test issue.

## Approvals and draft pull requests

The intake agent can answer questions, ask for details, or hand a small, clear change or ordinary bug fix to the implementation agent. Other changes need an approved plan. Reply to the plan in OpenChamber to approve it.

To enable draft PR handoff, set these values in `.env`:

- `LINEAR_BRIDGE_GITHUB_REPO`: the **target** repository in `owner/repo` format.
- `LINEAR_BRIDGE_GITHUB_TOKEN`: a token with Contents and Pull requests read/write access for that repo.
- `LINEAR_BRIDGE_LINEAR_API_KEY`: a Linear API key for the configured agent account.
- `LINEAR_BRIDGE_OPENCHAMBER_ORIGIN`: the HTTPS origin of your OpenChamber instance.

Start from a clean target checkout of the current GitHub `main`. The receiver publishes only a verified change on its review branch and posts the draft PR link. It blocks empty diffs, sensitive or automation files, and runs that did not start from the current GitHub `main`. The receiver never merges or deploys.

With draft PR handoff enabled, set `LINEAR_BRIDGE_OPERATOR_EMAIL` to the configured human operator's email to allow plan approval from a new Linear comment. That operator can also mention the agent in a new comment to add details or retry a blocked run.

## Local CLI and web clients

After the receiver has created its database, list recent runs from the terminal:

```sh
node --env-file=.env bin/spinningcogs.mjs runs
node --env-file=.env bin/spinningcogs.mjs runs 10
node --env-file=.env bin/spinningcogs.mjs cleanup-preview OPS-123
```

`cleanup-preview` checks which merged runs can be cleaned up. It does not archive sessions or remove worktrees.

The read-only HTTP API is off unless `SPINNINGCOGS_API_TOKEN` is set. Use a random token of at least 32 URL-safe characters. Access this API from the web client's server and keep the token on that server, outside browser code. The web client's server should check who can see run details before returning them to a browser.

`GET /api/v1/runs?limit=10` accepts `Authorization: Bearer <token>`. `limit` is optional, defaults to 25, and accepts integers from 1 to 100. Runs appear newest first, in the same JSON format as the CLI:

```json
{
  "runs": [
    {
      "id": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "issue": {
        "identifier": "OPS-123",
        "title": "Add a report filter",
        "url": "https://linear.app/example/issue/OPS-123/add-a-report-filter"
      },
      "stage": "draft_opened",
      "attempts": 0,
      "sessionId": "ses_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ]
}
```

Errors have the form `{"error":"invalid_query"}`. The API returns `400` for an invalid query, `401` for missing or invalid credentials, `404` when disabled, `405` for a method other than GET, and `500` if the run list cannot be read. It does not accept actions that start, approve, or clean up a run.

## State and verification

New installations use `~/.local/state/spinningcogs/` by default. If `~/.local/state/factoryspan/` already exists, SpinningCogs keeps using it. Set `LINEAR_BRIDGE_STATE_DIR` to choose a different directory. Use one receiver per state directory, and give each target its own directory.

To take over an existing bridge, stop its receiver first. Point SpinningCogs at the same target checkout and the existing state directory. Keep the directory in place so Git and OpenCode can still find the recorded worktrees. Keep the existing database to preserve run history and avoid starting the same work twice.

The `factoryspan` command, `bin/factoryspan.mjs` entry point, and `FACTORYSPAN_*` settings still work. If you set both names for a setting, SpinningCogs uses the `SPINNINGCOGS_*` value.

Run `npm test` to check the engine, CLI, and API with local fixtures. Tests do not need live Linear, GitHub, or OpenCode accounts.

Run `npm ci` to install the development tools, then run `npm run typecheck` to check the TypeScript source. `npm pack` builds JavaScript for the packaged CLI.
