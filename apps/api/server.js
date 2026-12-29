import { connect, dir, masterKey, logger } from "../../scripts/runtime.js";
import { serve, createAdaptorServer } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { createApp, root } from "./app.ts";

const db = connect();
await db.ready();
const tunnel = process.env.TUNNEL_HOST && {
  host: process.env.TUNNEL_HOST,
  password: readFileSync("/run/secrets/tunnel-password", "utf8").trim(),
};
const { app, tick, close } = createApp({
  dir,
  key: masterKey(),
  db,
  tunnel,
  logger,
});
const web = join(root, "apps/web/dist");
if (process.env.SERVE_CONSOLE !== "false" && existsSync(web)) {
  app.get("*", serveStatic({ root: web }));
}
const server = serve(
  { fetch: app.fetch, hostname: process.env.HOST || "127.0.0.1", port: 3490 },
  () => logger.info("Spinning Cogs API on http://127.0.0.1:3490"),
);
let gateway;
if (tunnel) {
  const path = "/run/cogs/console.sock";
  rmSync(path, { force: true });
  gateway = createAdaptorServer({
    fetch: (request, env) => app.fetch(request, { ...env, tunnel: true }),
  });
  gateway.listen(path);
}
let busy = false;
const timer = setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    await tick();
  } catch (e) {
    logger.error("Demo tick failed", e);
  } finally {
    busy = false;
  }
}, 500);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    clearInterval(timer);
    gateway?.close();
    server.close(async () => {
      await close();
      await db.close();
    });
  });
}
