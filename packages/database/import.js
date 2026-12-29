import { DatabaseSync } from "node:sqlite";
import { sql } from "drizzle-orm";
import {
  admin,
  org,
  deployments,
  factories,
  tickets,
  runs,
  projectVersions,
  projects,
  repositoryAccounts,
} from "./schema.js";

// Keep the source on disk and preserve IDs, history, credential ciphertext and
// exact Git revisions. Only allow importing into a completely empty workspace.
export async function importPilot(database, path, verifySecret) {
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    source.exec("BEGIN");
    const rows = (table) => source.prepare("SELECT * FROM " + table).all();
    // Use the same ordering and identity as the PostgreSQL upgrade. The
    // active deployment must be the last project version even after rollback.
    const bindings = source.prepare(
      "SELECT * FROM deployments WHERE factory = ? ORDER BY revision = ?, created, revision",
    );
    const ticketRevision = source.prepare(
      "SELECT revision FROM runs WHERE id = ?",
    );
    const versions = new Map();
    const active = new Map();
    const counts = {};
    await database.db.transaction(async (tx) => {
      await tx.execute(
        sql`lock table admin,org,deployments,factories,tickets,runs,projects,project_versions,repository_accounts in access exclusive mode`,
      );
      if ((await tx.select().from(repositoryAccounts).limit(1)).length)
        throw Error("Import requires an empty PostgreSQL workspace.");
      for (const [name, table] of Object.entries({
        admin,
        org,
        deployments,
        factories,
        tickets,
        runs,
      })) {
        if ((await tx.select().from(table).limit(1)).length)
          throw Error("Import requires an empty PostgreSQL workspace.");
        const records = rows(name);
        counts[name] = records.length;
        for (const row of records) {
          for (const column of [
            "files",
            "config",
            "request",
            "state",
            "repository",
          ])
            if (row[column] != null) row[column] = JSON.parse(row[column]);
          for (const column of ["hash", "salt", "credentials"])
            if (row[column]) row[column] = Buffer.from(row[column]);
          if (table === factories) {
            const { id, revision, credentials, received } = row;
            if (credentials) verifySecret(id, credentials);
            await tx.insert(factories).values({ id, revision });
            for (const [index, deployment] of bindings
              .all(id, revision)
              .entries()) {
              const version = index + 1;
              versions.set(deployment.revision, version);
              const { policy, reviewAll, ...config } = JSON.parse(
                deployment.config,
              );
              await tx.insert(projectVersions).values({
                project: id,
                factory: id,
                version,
                created: deployment.created,
                config: { ...config, description: "" },
              });
            }
            const version = versions.get(revision);
            active.set(id, version);
            await tx
              .insert(projects)
              .values({ id, version, credentials, received });
            continue;
          }
          if (table === tickets) {
            row.project = row.factory;
            const run = ticketRevision.get(row.id);
            row.version = run
              ? versions.get(run.revision)
              : active.get(row.project);
          }
          await tx.insert(table).values(row);
        }
      }
      await tx.execute(
        sql`select setval(pg_get_serial_sequence('tickets','id'),coalesce(max(id),0)+1,false) from tickets`,
      );
    });
    return counts;
  } finally {
    source.close();
  }
}
