import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { eq, and, or, lte, desc, asc, sql, isNotNull } from "drizzle-orm";
import {
  admin,
  org,
  repositoryAccounts,
  deployments,
  factories,
  projects,
  projectVersions,
  tickets,
  runs,
  deliveries,
} from "./schema.js";

const migrationsFolder = fileURLToPath(
  new URL("./migrations", import.meta.url),
);

export function database(config = {}, schema = "public", logger = console) {
  if (!/^(public|isolated_[a-f0-9]{32})$/.test(schema))
    throw Error("Invalid workspace schema");
  const pool = new Pool({
    ...config,
    max: 8,
    connectionTimeoutMillis: 5000,
    options: "-c search_path=" + schema,
  });
  pool.on("error", (e) =>
    logger.error("PostgreSQL connection error", { code: e.code }),
  );
  const db = drizzle(pool);
  async function upgrade() {
    const client = await pool.connect();
    try {
      await client.query("SELECT pg_advisory_lock(43098231)");
      await migrate(drizzle(client), {
        migrationsFolder,
        migrationsSchema: schema,
      });
    } finally {
      client.release(true);
    }
  }
  async function isolated() {
    const name = "isolated_" + randomUUID().replaceAll("-", "");
    await pool.query("CREATE SCHEMA " + name);
    const workspace = database(config, name, logger);
    try {
      await workspace.upgrade();
      return workspace;
    } catch (e) {
      await workspace.dispose();
      throw e;
    }
  }
  async function dispose() {
    if (schema === "public") throw Error("Cannot dispose persistent database");
    try {
      await pool.query("DROP SCHEMA " + schema + " CASCADE");
    } finally {
      await pool.end();
    }
  }
  async function current(id, tx = db) {
    const [f] = await tx
      .select({
        id: factories.id,
        revision: factories.revision,
        config: deployments.config,
      })
      .from(factories)
      .innerJoin(deployments, eq(factories.revision, deployments.revision))
      .where(eq(factories.id, id));
    return f;
  }
  async function activate(id, config, files, previous, publish) {
    return db.transaction(async (tx) => {
      // Lock the ID even on first deployment, when no factory row exists yet.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
      const f = await current(id, tx);
      if ((f?.revision ?? null) !== (previous ?? null)) return null;
      const revision = publish();
      await tx
        .insert(deployments)
        .values({ revision, factory: id, created: Date.now(), config, files });

      await tx
        .insert(factories)
        .values({ id, revision })
        .onConflictDoUpdate({ target: factories.id, set: { revision } });
      return revision;
    });
  }
  const versionOf = (table) =>
    and(
      eq(
        projectVersions.project,
        table === projects ? projects.id : table.project,
      ),
      eq(projectVersions.version, table.version),
    );
  const projectFields = {
    id: projects.id,
    version: projects.version,
    received: projects.received,
    factory: projectVersions.factory,
    config: projectVersions.config,
  };
  async function currentProjects(tx = db) {
    const rows = await tx
      .select(projectFields)
      .from(projects)
      .innerJoin(projectVersions, versionOf(projects))
      .orderBy(asc(projects.id));
    return rows.map(({ config, ...row }) => ({ ...config, ...row }));
  }
  async function project(id, tx = db) {
    const [row] = await tx
      .select({
        ...projectFields,
        credentials: projects.credentials,
        revision: factories.revision,
      })
      .from(projects)
      .innerJoin(projectVersions, versionOf(projects))
      .innerJoin(factories, eq(projectVersions.factory, factories.id))
      .where(eq(projects.id, id));
    return row;
  }
  async function saveProject(
    id,
    { factory, ...config },
    credentials,
    previous,
    validateRoutes,
  ) {
    return db.transaction(async (tx) => {
      // Two projects cannot claim the same upstream route concurrently.
      // Provider checks run before this short, workspace-local critical section.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(current_schema()),hashtext('project-routes'))`,
      );
      const old = await project(id, tx);
      if (old?.version !== previous) return false;
      validateRoutes(await currentProjects(tx));
      const version = (previous ?? 0) + 1;
      await tx.insert(projectVersions).values({
        project: id,
        version,
        factory,
        config,
        created: Date.now(),
      });
      const values = { version, credentials, received: null };
      await tx
        .insert(projects)
        .values({ id, ...values })
        .onConflictDoUpdate({ target: projects.id, set: values });
      if (config.repository)
        await tx
          .update(org)
          .set({ repository: null })
          .where(
            sql`${org.repository}->'repository' = ${JSON.stringify(config.repository)}::jsonb`,
          );
      return true;
    });
  }
  async function organisation(tx = db) {
    return (
      await tx
        .select({
          name: org.name,
          description: org.description,
          inferenceReviewed: org.inferenceReviewed,
          setupComplete: org.setupComplete,
        })
        .from(org)
    )[0];
  }
  async function snapshot() {
    return db.transaction(
      async (tx) => {
        const list = await tx
          .select({
            id: factories.id,
            revision: factories.revision,
            config: deployments.config,
          })
          .from(factories)
          .innerJoin(deployments, eq(factories.revision, deployments.revision))
          .orderBy(asc(factories.id));
        const assignments = await tx
          .select({
            project: projectVersions.project,
            factory: projectVersions.factory,
            version: projectVersions.version,
            created: projectVersions.created,
          })
          .from(projectVersions)
          .orderBy(
            desc(projectVersions.created),
            desc(projectVersions.version),
          );
        const [legacy] = await tx
          .select({ repository: org.repository })
          .from(org);
        const versions = await tx
          .select({
            factory: deployments.factory,
            revision: deployments.revision,
            created: deployments.created,
          })
          .from(deployments)
          .orderBy(desc(deployments.created));
        const history = await tx
          .select({
            id: runs.id,
            project: tickets.project,
            version: tickets.version,
            factoryName: sql`${deployments.config}->>'name'`,
            context: projectVersions.config,
            factory: tickets.factory,
            request: tickets.request,
            revision: runs.revision,
            created: runs.created,
            state: runs.state,
          })
          .from(runs)
          .innerJoin(tickets, eq(tickets.id, runs.id))
          .innerJoin(projectVersions, versionOf(tickets))
          .innerJoin(deployments, eq(deployments.revision, runs.revision))
          .orderBy(desc(runs.created), desc(runs.id));
        const recent = tx
          .select({
            id: deliveries.id,
            position:
              sql`row_number() over (partition by ${deliveries.project} order by ${deliveries.received} desc, ${deliveries.id} desc)`.as(
                "position",
              ),
          })
          .from(deliveries)
          .as("recent");
        const diagnostics = await tx
          .select({
            id: deliveries.id,
            project: deliveries.project,
            version: deliveries.version,
            factory: deliveries.factory,
            delivery: deliveries.delivery,
            received: deliveries.received,
            revision: deliveries.revision,
            event: deliveries.event,
            status: deliveries.status,
            reason: deliveries.reason,
            attempts: deliveries.attempts,
            duplicates: deliveries.duplicates,
            run: deliveries.run,
          })
          .from(deliveries)
          .innerJoin(recent, eq(recent.id, deliveries.id))
          .where(or(lte(recent.position, 20), eq(deliveries.status, "failed")))
          .orderBy(desc(deliveries.received), desc(deliveries.id));
        return {
          deliveries: diagnostics,
          org: await organisation(tx),
          factories: list.map(({ config, ...row }) => ({
            ...row,
            name: config.name,
            reviewAll: !!config.reviewAll,
            policy: config.policy,
          })),
          projects: await currentProjects(tx),
          assignments,
          legacyRepository: legacy?.repository?.repository ?? undefined,
          deployments: versions,
          runs: history.map(({ request, state, context, ...row }) => ({
            ...request,
            ...state,
            ...row,
            projectName: context.name,
            repository: context.repository ?? null,
          })),
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
  // Pin both sides before accepting a delivery, including simulations.
  async function stillActive(tx, target, lock) {
    const [row] = await tx
      .select({ version: projects.version })
      .from(projects)
      .where(eq(projects.id, target.id))
      .for(lock);
    if (row?.version !== target.version) return false;
    const [active] = await tx
      .select({ revision: factories.revision })
      .from(factories)
      .where(eq(factories.id, target.factory))
      .for("share");
    return active?.revision === target.revision;
  }
  async function intake(f, request, delivery, now, initial) {
    return db.transaction(async (tx) => {
      if (!(await stillActive(tx, f, "share"))) return undefined;
      return insertRun(tx, f, request, delivery, now, initial);
    });
  }
  async function insertRun(tx, f, request, delivery, now, initial) {
    const [ticket] = await tx
      .insert(tickets)
      .values({
        project: f.id,
        version: f.version,
        factory: f.factory,
        eventId: request.eventId,
        delivery,
        request,
      })
      .onConflictDoNothing()
      .returning({ id: tickets.id });
    if (!ticket) return null;
    if (request.sample && !request.identifier) {
      request.identifier = "SIM-" + (ticket.id + 100);
      initial.history[0].detail = request.identifier + " · Simulated event";
      await tx
        .update(tickets)
        .set({ request })
        .where(eq(tickets.id, ticket.id));
    }
    await tx.insert(runs).values({
      id: ticket.id,
      revision: f.revision,
      created: now,
      due: now + 2000,
      state: initial,
    });
    return ticket.id;
  }

  async function receive(f, row, sameWorkspace) {
    return db.transaction(async (tx) => {
      if (!(await stillActive(tx, f, "update"))) return false;
      if (sameWorkspace)
        await tx
          .update(projects)
          .set({
            received: sql`greatest(${projects.received}, ${row.received})`,
          })
          .where(eq(projects.id, f.id));
      // Providers can resend a signed event with a different delivery ID.
      // The project lock orders receipts. Lock the first copy too so a worker
      // cannot finish between our lookup and linking this duplicate to its run.
      if (row.eventKey) {
        const [original] = await tx
          .select({ run: deliveries.run })
          .from(deliveries)
          .where(
            and(
              eq(deliveries.project, f.id),
              eq(deliveries.eventKey, row.eventKey),
            ),
          )
          .orderBy(asc(deliveries.id))
          .limit(1)
          .for("update");
        if (original)
          row = {
            ...row,
            status: "duplicate",
            run: original.run,
            payload: null,
            due: null,
          };
      }
      await tx
        .insert(deliveries)
        .values({
          ...row,
          project: f.id,
          version: f.version,
          factory: f.factory,
          revision: f.revision,
          credentials: row.payload ? f.credentials : null,
        })
        .onConflictDoUpdate({
          target: [deliveries.project, deliveries.delivery],
          set: { duplicates: sql`${deliveries.duplicates} + 1` },
        });
      return true;
    });
  }

  // Commit short claims before calling intake services. A new token fences off stale workers.
  async function claimDeliveries(now, maxAttempts) {
    return db.transaction(async (tx) => {
      const batch = await tx
        .select({
          id: deliveries.id,
          project: deliveries.project,
          version: deliveries.version,
          factory: deliveries.factory,
          revision: deliveries.revision,
          delivery: deliveries.delivery,
          received: deliveries.received,
          payload: deliveries.payload,
          eventKey: deliveries.eventKey,
          attempts: deliveries.attempts,
          config: projectVersions.config,
          credentials: deliveries.credentials,
        })
        .from(deliveries)
        .innerJoin(projectVersions, versionOf(deliveries))
        .where(lte(deliveries.due, now))
        .orderBy(asc(deliveries.due), asc(deliveries.id))
        .limit(8)
        .for("update", { of: deliveries, skipLocked: true });
      const jobs = [];
      for (const row of batch) {
        const exhausted = row.attempts >= maxAttempts;
        const claim = randomUUID();
        const attempts = row.attempts + 1;
        await tx
          .update(deliveries)
          .set(
            exhausted
              ? {
                  status: "failed",
                  claim: null,
                  due: null,
                  reason: "Worker interrupted",
                }
              : {
                  status: "processing",
                  claim,
                  attempts,
                  due: now + 30000,
                  reason: null,
                },
          )
          .where(eq(deliveries.id, row.id));
        if (!exhausted) jobs.push({ ...row, claim, attempts });
      }
      return jobs;
    });
  }

  async function finishDelivery(job, result, initial = undefined) {
    const owned = and(
      eq(deliveries.id, job.id),
      eq(deliveries.claim, job.claim),
    );
    return db.transaction(async (tx) => {
      const [active] = await tx
        .select({ id: deliveries.id })
        .from(deliveries)
        .where(owned)
        .for("update");
      if (!active) return;
      const changes = { claim: null, due: null, ...result };
      if (initial) {
        const { request } = result;
        delete changes.request;
        const f = {
          id: job.project,
          version: job.version,
          factory: job.factory,
          revision: job.revision,
        };
        const run = await insertRun(
          tx,
          f,
          request,
          job.delivery,
          job.received,
          initial,
        );
        if (run) Object.assign(changes, { status: "created", run });
        else {
          const [original] = await tx
            .select({ id: tickets.id })
            .from(tickets)
            .where(
              and(
                eq(tickets.project, job.project),
                or(
                  eq(tickets.eventId, request.eventId),
                  eq(tickets.delivery, job.delivery),
                ),
              ),
            );
          Object.assign(changes, { status: "duplicate", run: original?.id });
        }
      }
      if (!["failed", "retrying"].includes(changes.status))
        Object.assign(changes, { payload: null, credentials: null });
      await tx.update(deliveries).set(changes).where(owned);
      if (changes.run && job.eventKey)
        await tx
          .update(deliveries)
          .set({ run: changes.run })
          .where(
            and(
              eq(deliveries.project, job.project),
              eq(deliveries.eventKey, job.eventKey),
              eq(deliveries.status, "duplicate"),
            ),
          );
    });
  }

  async function retryDelivery(id) {
    const rows = await db
      .update(deliveries)
      .set({ status: "queued", attempts: 0, reason: null, due: Date.now() })
      .where(and(eq(deliveries.id, id), eq(deliveries.status, "failed")))
      .returning({ id: deliveries.id });
    return rows.length > 0;
  }
  // A state transition and its next scheduled step commit together. On process
  // failure PostgreSQL releases the lock and another worker can retry.
  async function transition(id, now, apply, batchSize = 100) {
    return db.transaction(async (tx) => {
      const query = tx
        .select({
          id: runs.id,
          due: runs.due,
          state: runs.state,
          request: tickets.request,
          project: tickets.project,
          factory: tickets.factory,
          revision: runs.revision,
          context: projectVersions.config,
          config: deployments.config,
        })
        .from(runs)
        .innerJoin(tickets, eq(tickets.id, runs.id))
        .innerJoin(deployments, eq(deployments.revision, runs.revision))
        .innerJoin(projectVersions, versionOf(tickets))
        .where(id === null ? lte(runs.due, now) : eq(runs.id, id))
        .orderBy(asc(runs.due), asc(runs.id))
        .limit(id === null ? batchSize : 1);
      const rows = await query.for("update", {
        of: runs,
        skipLocked: id === null,
      });
      for (const r of rows) {
        const next = apply({
          ...r.request,
          ...r.state,
          id: r.id,
          due: r.due,
          project: r.project,
          projectName: r.context.name,
          projectDescription: r.context.description,
          repository: r.context.repository ?? null,
          factory: r.factory,
          revision: r.revision,
          config: {
            name: r.config.name,
            reviewAll: r.config.reviewAll,
            policy: r.config.policy,
          },
        });
        if (!next) continue;
        await tx
          .update(runs)
          .set({
            state: {
              ...r.state,
              ...next.changes,
              history: next.entry
                ? [...r.state.history, next.entry]
                : r.state.history,
            },
            due: next.due,
          })
          .where(eq(runs.id, r.id));
      }
      return rows.length;
    });
  }
  return {
    db,
    pool,
    upgrade,
    isolated,
    dispose,
    close: () => pool.end(),
    snapshot,
    factory: current,
    project,
    currentProjects,
    saveProject,
    activate,
    intake,
    transition,
    ready: async () => {
      await db.select({ id: org.id }).from(org).limit(1);
    },
    admin: async () => (await db.select().from(admin))[0],
    createAdmin: async (values) =>
      (
        await db
          .insert(admin)
          .values(values)
          .onConflictDoNothing()
          .returning({ id: admin.id })
      ).length === 1,
    org: organisation,
    repositoryAccounts: () => db.select().from(repositoryAccounts),
    // Serialise refresh, reconnect and disconnect. Both providers rotate refresh tokens.
    updateRepositoryAccount: (provider, update) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext('repository'), hashtext(${provider}))`,
        );
        const where = eq(repositoryAccounts.provider, provider);
        const [current] = await tx
          .select()
          .from(repositoryAccounts)
          .where(where);
        const credentials = await update(current?.credentials);
        if (credentials === null)
          await tx.delete(repositoryAccounts).where(where);
        else if (credentials !== current?.credentials)
          await tx
            .insert(repositoryAccounts)
            .values({ provider, credentials })
            .onConflictDoUpdate({
              target: repositoryAccounts.provider,
              set: { credentials },
            });
      }),
    async saveSetupProgress({ complete = false } = {}) {
      const rows = await db
        .update(org)
        .set({
          inferenceReviewed: true,
          ...(complete && { setupComplete: true }),
        })
        .where(and(eq(org.id, 1), isNotNull(org.inference)))
        .returning({ id: org.id });
      return rows.length === 1;
    },
    inference: async () =>
      (await db.select({ blob: org.inference }).from(org))[0]?.blob,
    saveInference: async (blob) =>
      db
        .update(org)
        .set({ inference: blob, inferenceReviewed: blob != null })
        .where(eq(org.id, 1)),
    saveOrg: (name, description) =>
      db
        .insert(org)
        .values({ name, description })
        .onConflictDoUpdate({ target: org.id, set: { name, description } }),
    deploymentFiles: async (revision) =>
      (
        await db
          .select({ files: deployments.files })
          .from(deployments)
          .where(eq(deployments.revision, revision))
      )[0]?.files,
    receive,
    claimDeliveries,
    finishDelivery,
    retryDelivery,
  };
}
