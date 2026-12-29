import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLogger } from "@cogs/connectors";
import { database } from "@cogs/database";
const root = fileURLToPath(new URL("../", import.meta.url));
const dev = process.env.COGS_DEV === "1";
export const dir = join(root, ".cogs", dev ? "dev" : "");
process.umask(0o077);
for (const file of [join(dev ? dir : root, ".env"), join(dir, "runtime.env")])
  if (existsSync(file)) process.loadEnvFile(file);
export const logger = createLogger(process.env.COGS_LOG_PROVIDER, dir);
export function connect() {
  if (process.env.DATABASE_URL)
    return database(
      { connectionString: process.env.DATABASE_URL },
      "public",
      logger,
    );
  if (!process.env.PGPASSWORD)
    throw Error("Run pnpm run db:up or configure DATABASE_URL first.");
  return database(
    {
      host: process.env.PGHOST || "127.0.0.1",
      port: Number(process.env.PGPORT || 55439),
    },
    "public",
    logger,
  );
}
export function masterKey() {
  return process.env.COGS_MASTER_KEY
    ? Buffer.from(process.env.COGS_MASTER_KEY, "base64")
    : readFileSync(join(dir, "master.key"));
}
