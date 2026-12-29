import { createHash, randomBytes } from "node:crypto";
import { codeHosts } from "@cogs/contracts/providers";
import { check, InputError } from "./errors.js";
import { repositoryAdapter } from "./repositories.js";

const githubApi = "https://api.github.com";
const gitlabApi = "https://gitlab.com/api/v4";
const github = {
  api: githubApi,
  authorize: "https://github.com/login/oauth/authorize",
  token: "https://github.com/login/oauth/access_token",
  username: (user) => user.login,
  path: (repo) => repo.full_name,
  private: (repo) => repo.private !== false,
  async revoke(send, client, access) {
    const basic = Buffer.from(
      client.client_id + ":" + client.client_secret,
    ).toString("base64");
    await send(
      githubApi +
        "/applications/" +
        encodeURIComponent(client.client_id) +
        "/token",
      {
        method: "DELETE",
        headers: {
          Authorization: "Basic " + basic,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ access_token: access }),
      },
    );
  },
  // Never trust an installation ID from the browser. The user token narrows
  // access to repositories shared by the installation and this user.
  async list(get, { installation, page }, target) {
    const batch = Math.floor(installation / 100);
    const { installations, total_count } = await get(
      "/user/installations?per_page=100&page=" + (batch + 1),
    );
    const current = installations[installation % 100];
    const nextInstallation =
      installation + 1 < total_count
        ? { installation: installation + 1, page: 1 }
        : undefined;
    if (
      !current ||
      current.suspended_at ||
      (target &&
        current.account.login.toLowerCase() !== target.owner.toLowerCase())
    )
      return { rows: [], next: nextInstallation };
    const data = await get(
      "/user/installations/" +
        current.id +
        "/repositories?per_page=100&page=" +
        page,
    );
    return {
      rows: data.repositories,
      next:
        page * 100 < data.total_count
          ? { installation, page: page + 1 }
          : nextInstallation,
    };
  },
  branch: (path, branch) =>
    "/repos/" + path + "/branches/" + encodeURIComponent(branch),
};
const gitlab = {
  api: gitlabApi,
  authorize: "https://gitlab.com/oauth/authorize",
  token: "https://gitlab.com/oauth/token",
  scope: "read_api read_repository",
  username: (user) => user.username,
  path: (repo) => repo.path_with_namespace,
  private: (repo) => repo.visibility !== "public",
  async revoke(send, client, access) {
    await send("https://gitlab.com/oauth/revoke", {
      method: "POST",
      body: new URLSearchParams({ ...client, token: access }),
    });
  },
  async list(get, { page }, target) {
    const query = new URLSearchParams({
      membership: "true",
      per_page: "100",
      page: String(page),
      order_by: "id",
      sort: "asc",
    });
    if (target) query.set("search", target.name);
    const rows = await get("/projects?" + query);
    return {
      rows,
      next:
        rows.length === 100 ? { installation: 0, page: page + 1 } : undefined,
    };
  },
  branch: (path, branch) =>
    "/projects/" +
    encodeURIComponent(path) +
    "/repository/branches/" +
    encodeURIComponent(branch),
};

const first = { installation: 0, page: 1 };
const random = () => randomBytes(32).toString("base64url");
const reconnect =
  "Code host access failed. Check repository permissions or reconnect your account.";
export function repositoryProviders(env, request = fetch) {
  async function send(url, options = {}) {
    try {
      const res = await request(url, {
        ...options,
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          Accept: "application/json",
          "User-Agent": "Spinning-Cogs",
          ...options.headers,
        },
      });
      if (!res.ok) throw Error();
      return res.status === 204 ? null : await res.json();
    } catch {
      // Token endpoints and provider errors may echo credentials.
      throw new InputError(reconnect, 502);
    }
  }
  return Object.fromEntries(
    Object.keys(codeHosts).map((codeForge) => {
      const provider = { github, gitlab }[codeForge];
      const prefix = "COGS_" + codeForge.toUpperCase();
      const client = {
        client_id: env[prefix + "_CLIENT_ID"]?.trim(),
        client_secret: env[prefix + "_CLIENT_SECRET"]?.trim(),
      };
      const slug = env.COGS_GITHUB_APP_SLUG?.trim();
      const installUrl =
        codeForge === "github" && slug && /^[a-z0-9-]+$/i.test(slug)
          ? "https://github.com/apps/" + slug + "/installations/new"
          : undefined;
      const configured = Boolean(
        client.client_id &&
        client.client_secret &&
        (codeForge !== "github" || installUrl),
      );
      const get = (access) => (path) =>
        send(provider.api + path, {
          headers: { Authorization: "Bearer " + access },
        });
      async function exchange(form) {
        const data = await send(provider.token, {
          method: "POST",
          body: new URLSearchParams({ ...client, ...form }),
        });
        check(
          typeof data?.access_token === "string" &&
            data.access_token &&
            typeof data.refresh_token === "string" &&
            data.refresh_token &&
            Number.isSafeInteger(data.expires_in) &&
            data.expires_in > 0 &&
            !data.error,
          reconnect,
          502,
        );
        if (provider.scope && data.scope)
          check(
            provider.scope
              .split(" ")
              .every((scope) => data.scope.split(" ").includes(scope)),
            reconnect,
            502,
          );
        return {
          access: data.access_token,
          refresh: data.refresh_token,
          expires: Date.now() + data.expires_in * 1000,
        };
      }
      return [
        codeForge,
        {
          configured,
          installUrl,
          clientId: client.client_id,
          start(origin) {
            check(
              configured,
              "Configure the code host credentials on the server first.",
              409,
            );
            const state = random(),
              verifier = random();
            const redirect = origin + "/api/repository/callback/" + codeForge;
            const query = new URLSearchParams({
              client_id: client.client_id,
              redirect_uri: redirect,
              response_type: "code",
              state,
              code_challenge: createHash("sha256")
                .update(verifier)
                .digest("base64url"),
              code_challenge_method: "S256",
              scope: provider.scope ?? "offline_access",
            });
            return {
              url: provider.authorize + "?" + query,
              pending: {
                codeForge,
                state,
                verifier,
                redirect,
                until: Date.now() + 600000,
              },
            };
          },
          async connect({ verifier, redirect }, code) {
            const tokens = await exchange({
              code,
              redirect_uri: redirect,
              code_verifier: verifier,
              grant_type: "authorization_code",
            });
            const account = provider.username(
              await get(tokens.access)("/user"),
            );
            check(typeof account === "string" && account, reconnect, 502);
            return { ...tokens, account, redirect, clientId: client.client_id };
          },
          async refresh(tokens) {
            check(tokens.refresh, reconnect, 409);
            const next = await exchange({
              grant_type: "refresh_token",
              refresh_token: tokens.refresh,
              ...(codeForge === "gitlab" && { redirect_uri: tokens.redirect }),
            });
            return { ...tokens, ...next };
          },
          revoke: (access) => provider.revoke(send, client, access),
          async list(access, cursor = first) {
            const { rows, next } = await provider.list(get(access), cursor);
            const repositories = [];
            for (const row of rows) {
              const parts = provider.path(row)?.split("/") ?? [];
              const name = parts.pop(),
                owner = parts.join("/");
              if (
                !name ||
                name.length > 100 ||
                owner.length > 200 ||
                !Number.isSafeInteger(row.id)
              )
                continue;
              const repository = {
                codeForge,
                owner,
                name,
                repositoryId: row.id,
              };
              try {
                repositoryAdapter(repository);
              } catch {
                continue;
              }
              repositories.push({
                ...repository,
                private: provider.private(row),
              });
            }
            return { repositories, next };
          },
          async test(access, repository) {
            const path = repository.owner + "/" + repository.name;
            const read = get(access);
            let cursor = first;
            do {
              const { rows, next } = await provider.list(
                read,
                cursor,
                repository,
              );
              const match = rows.find(
                (row) =>
                  row.id === repository.repositoryId &&
                  provider.path(row).toLowerCase() === path.toLowerCase(),
              );
              if (match) {
                const branch = match.default_branch;
                check(
                  typeof branch === "string" && branch,
                  "No readable default branch. Check access and initialise the repository.",
                  409,
                );
                const result = await read(provider.branch(path, branch));
                check(result.name === branch, reconnect, 502);
                return { defaultBranch: branch };
              }
              cursor = next;
            } while (cursor);
            throw new InputError(
              "Repository is no longer authorized. Check access and choose it again.",
              409,
            );
          },
        },
      ];
    }),
  );
}
