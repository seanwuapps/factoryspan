import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runInNewContext } from "node:vm";
import { database } from "@cogs/database";
import { repositoryProviders, inferenceAdapter } from "@cogs/connectors";
import { runtimeConfig } from "@cogs/factory";
import { createApp } from "../apps/api/app.ts";

test("repository accounts require explicit provider setup", () => {
  for (const provider of Object.values(repositoryProviders({}))) {
    assert.equal(provider.configured, false);
    assert.throws(() => provider.start("http://localhost"), /Configure/);
  }
});

for (const codeForge of ["github", "gitlab"]) {
  test(
    codeForge +
      " authorization, private project repository, deployment and disconnect",
    async (t) => {
      const github = codeForge === "github";
      const host = { codeForge };
      const owner = github ? "team" : "team/group";
      const path = owner + "/app";
      const repository = { codeForge, owner, name: "app", repositoryId: 12 };
      const row = {
        id: 12,
        default_branch: "main",
        ...(github
          ? { full_name: path, private: true }
          : { path_with_namespace: path, visibility: "private" }),
      };
      const env = {
        ["COGS_" + codeForge.toUpperCase() + "_CLIENT_ID"]: "client",
        ["COGS_" + codeForge.toUpperCase() + "_CLIENT_SECRET"]:
          "private-secret",
        COGS_GITHUB_APP_SLUG: "cogs-test",
      };
      const sensitive =
        /private-secret|private-token|private-refresh|private-code/;
      let auth,
        removed = false,
        fail = false,
        refreshes = 0,
        revocations = 0;
      const request = async (url, options) => {
        assert.equal(options.redirect, "error");
        const { pathname, hostname, searchParams } = new URL(url);
        assert.equal(
          hostname,
          github
            ? pathname.startsWith("/login/")
              ? "github.com"
              : "api.github.com"
            : "gitlab.com",
        );
        const { body, headers } = options;
        if (
          pathname === (github ? "/login/oauth/access_token" : "/oauth/token")
        ) {
          assert.equal(body.get("client_secret"), "private-secret");
          const refresh = body.get("grant_type") === "refresh_token";
          if (refresh) {
            refreshes++;
            assert.equal(body.get("refresh_token"), "private-refresh");
            if (!github)
              assert.equal(body.get("redirect_uri"), auth.get("redirect_uri"));
          } else {
            assert.equal(body.get("code"), "private-code");
            assert.equal(body.get("redirect_uri"), auth.get("redirect_uri"));
            assert.equal(
              createHash("sha256")
                .update(body.get("code_verifier"))
                .digest("base64url"),
              auth.get("code_challenge"),
            );
          }
          return Response.json({
            access_token: refresh ? "private-token-2" : "private-token",
            refresh_token: refresh ? "private-refresh-2" : "private-refresh",
            expires_in: refresh ? 7200 : 1,
            scope: github ? "" : "read_api read_repository",
          });
        }
        if (
          pathname === (github ? "/applications/client/token" : "/oauth/revoke")
        ) {
          revocations++;
          if (github) {
            assert.equal(options.method, "DELETE");
            assert.equal(JSON.parse(body).access_token, "private-token-2");
            return new Response(null, { status: 204 });
          }
          assert.equal(body.get("token"), "private-token-2");
          return new Response("private-secret", { status: 503 });
        }
        if (pathname === (github ? "/user" : "/api/v4/user")) {
          assert.equal(headers.Authorization, "Bearer private-token");
          return Response.json(github ? { login: "sam" } : { username: "sam" });
        }
        assert.equal(headers.Authorization, "Bearer private-token-2");
        if (fail)
          return Response.json({ error: "private-secret" }, { status: 401 });
        if (github && pathname === "/user/installations")
          return Response.json({
            total_count: 2,
            installations: [
              { id: 45, account: { login: "team" } },
              { id: 46, account: { login: "other" } },
            ],
          });
        if (github && pathname === "/user/installations/45/repositories")
          return Response.json({
            total_count: removed ? 0 : 1,
            repositories: removed ? [] : [row],
          });
        if (github && pathname === "/user/installations/46/repositories")
          return Response.json({ total_count: 0, repositories: [] });
        if (!github && pathname === "/api/v4/projects") {
          assert.equal(searchParams.get("membership"), "true");
          return Response.json(removed ? [] : [row]);
        }
        assert.equal(
          pathname,
          github
            ? "/repos/team/app/branches/main"
            : "/api/v4/projects/team%2Fgroup%2Fapp/repository/branches/main",
        );
        return Response.json({ name: "main" });
      };
      const root = database({
        connectionString: process.env.TEST_DATABASE_URL,
      });
      const db = await root.isolated();
      const dir = mkdtempSync(join(tmpdir(), "cogs-repository-"));
      const { app, close } = createApp({
        db,
        dir,
        key: randomBytes(32),
        env,
        providers: repositoryProviders(env, request),
        infer: inferenceAdapter(async () =>
          Response.json({
            stop_reason: "end_turn",
            content: [{ type: "text", text: "OK" }],
            usage: { input_tokens: 1, output_tokens: 1 },
          }),
        ),
      });
      t.after(async () => {
        await close();
        await db.dispose();
        await root.close();
        rmSync(dir, { force: true, recursive: true });
      });
      let cookie = "";
      async function api(route, data, status = 200) {
        const res = await app.request("/api/v1/" + route, {
          method: data ? "POST" : "GET",
          headers: {
            "Content-Type": "application/json",
            "X-Cogs": "1",
            cookie,
          },
          body: JSON.stringify(data),
        });
        cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
        const text = await res.text();
        assert.doesNotMatch(text, sensitive);
        assert.equal(res.status, status, route + " " + text.slice(0, 200));
        return JSON.parse(text);
      }
      await api("repository/authorize", host, 401);
      await api("login", { demo: true });
      await api("repository/authorize", host, 403);
      await api("repository/accounts", undefined, 403);
      await api("login", {
        email: "admin@example.org",
        password: randomUUID(),
        setup: true,
      });
      await api("org", { name: "Test", description: "" });
      await api("inference", {
        provider: "anthropic",
        baseUrl: "https://api.anthropic.com/v1",
        model: "test-model",
        enabled: true,
        key: randomUUID(),
      });
      await api("repository/list", host, 409);
      const cancelled = new URL((await api("repository/authorize", host)).url)
        .searchParams;
      await api(
        "repository/callback",
        { ...host, state: cancelled.get("state") },
        400,
      );
      await api(
        "repository/callback",
        { ...host, state: cancelled.get("state"), code: "private-code" },
        409,
      );
      const url = new URL((await api("repository/authorize", host)).url);
      assert.equal(url.hostname, codeForge + ".com");
      auth = url.searchParams;
      assert.equal(auth.get("code_challenge_method"), "S256");
      assert.equal(
        auth.get("scope"),
        github ? "offline_access" : "read_api read_repository",
      );
      const state = auth.get("state");
      const callback = { ...host, state, code: "private-code" };
      await api("repository/callback", { ...callback, state: "wrong" }, 409);
      await api(
        "repository/callback",
        { ...callback, codeForge: github ? "gitlab" : "github" },
        409,
      );
      const location = new URL(auth.get("redirect_uri"));
      location.search = new URLSearchParams({
        state,
        code: callback.code,
        installation_id: "999",
      });
      // A cross-site GET receives only the bootstrap document, without any cookie.
      const page = await app.request(location.href);
      assert.equal(page.status, 200);
      assert.equal(page.headers.get("referrer-policy"), "no-referrer");
      assert.doesNotMatch(await page.text(), sensitive);
      let message;
      const script = await (
        await app.request("/api/repository-callback.js")
      ).text();
      await runInNewContext(script, {
        URLSearchParams,
        location,
        document: { querySelector: () => ({}) },
        window: { close() {} },
        history: {
          replaceState(_, __, path) {
            assert.equal(path, location.pathname);
          },
        },
        BroadcastChannel: class {
          postMessage(value) {
            message = value;
          }
          close() {}
        },
        fetch: (path, options) =>
          app.request(path, {
            ...options,
            headers: { ...options.headers, cookie },
          }),
      });
      assert.equal(message.ok, true, message.error);
      assert.doesNotMatch(JSON.stringify(message), sensitive);
      await api("repository/callback", callback, 409);
      assert.equal(
        (await api("repository/accounts")).find(
          (a) => a.codeForge === codeForge,
        ).account,
        "sam",
      );
      const [listed] = await Promise.all([
        api("repository/list", host),
        api("repository/list", host),
      ]);
      assert.equal(refreshes, 1);
      assert.deepEqual(listed.repositories, [{ ...repository, private: true }]);
      if (github)
        assert.deepEqual(
          (await api("repository/list", { ...host, cursor: listed.next }))
            .repositories,
          [],
        );
      assert.doesNotMatch(
        (await db.repositoryAccounts())[0].credentials.toString(),
        sensitive,
      );
      await api("repository/test", { ...repository, repositoryId: 13 }, 409);
      assert.deepEqual(await api("repository/test", repository), {
        defaultBranch: "main",
      });
      await api("org/complete", { inference: "saved" });
      const factory = { id: randomUUID(), name: "Workflow" };
      const project = {
        factory: factory.id,
        id: randomUUID(),
        name: "Test",
        mode: "sandbox",
        teamKey: "OPS",
        triggers: ["issue_created"],
        repository,
      };
      const { revision } = await api("deploy", factory);
      const files = await api("deployments/" + revision);
      assert.equal(runtimeConfig(files).repository, undefined);
      await api("projects", project);
      const snapshot = await api("state");
      assert.equal("defaults" in snapshot, false);
      assert.equal("repository" in snapshot.factories[0], false);
      assert.deepEqual(snapshot.projects[0].repository, repository);
      removed = true;
      await api("projects", { ...project, version: 1 }, 409);
      await api("deploy", { ...factory, revision });
      fail = true;
      await api("repository/test", repository, 502);
      assert.deepEqual(await api("repository/disconnect", host), {
        revoked: github,
      });
      assert.equal(revocations, 1);
      assert.deepEqual(await db.repositoryAccounts(), []);
      await api("repository/test", repository, 409);
      assert.deepEqual((await api("state")).projects[0].repository, repository);
    },
  );
}
