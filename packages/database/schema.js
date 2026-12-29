import {
  pgTable,
  integer,
  boolean,
  text,
  jsonb,
  bigint,
  unique,
  primaryKey,
  foreignKey,
  index,
  customType,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const bytes = customType({ dataType: () => "bytea" });
const millis = (name) => bigint(name, { mode: "number" });
const singleton = () => integer("id").primaryKey().default(1);
export const admin = pgTable(
  "admin",
  {
    id: singleton(),
    email: text().notNull(),
    salt: bytes().notNull(),
    hash: bytes().notNull(),
  },
  (t) => [check("single_admin", sql`${t.id}=1`)],
);
export const org = pgTable(
  "org",
  {
    id: singleton(),
    name: text().notNull(),
    description: text().notNull(),
    inference: bytes(),
    inferenceReviewed: boolean("inference_reviewed").notNull().default(false),
    repository: jsonb(),
    setupComplete: boolean("setup_complete").notNull().default(false),
  },
  (t) => [check("single_org", sql`${t.id}=1`)],
);
export const repositoryAccounts = pgTable("repository_accounts", {
  provider: text().primaryKey(),
  credentials: bytes().notNull(),
});
export const deployments = pgTable(
  "deployments",
  {
    revision: text().primaryKey(),
    factory: text().notNull(),
    created: millis("created").notNull(),
    config: jsonb().notNull(),
    files: jsonb().notNull(),
  },
  (t) => [index("factory_history").on(t.factory, t.created)],
);
export const factories = pgTable("factories", {
  id: text().primaryKey(),
  revision: text()
    .notNull()
    .references(() => deployments.revision),
});

// Assignment and context are immutable. The current pointer and encrypted
// credentials can change without changing the meaning of existing work.
export const projectVersions = pgTable(
  "project_versions",
  {
    project: text().notNull(),
    version: integer().notNull(),
    factory: text()
      .notNull()
      .references(() => factories.id),
    created: millis("created").notNull(),
    config: jsonb().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.project, t.version] }),
    unique().on(t.project, t.version, t.factory),
  ],
);
export const projects = pgTable(
  "projects",
  {
    id: text().primaryKey(),
    version: integer().notNull(),
    credentials: bytes(),
    received: millis("received"),
  },
  (t) => [
    foreignKey({
      columns: [t.id, t.version],
      foreignColumns: [projectVersions.project, projectVersions.version],
    }),
  ],
);

function assignment(t) {
  return foreignKey({
    columns: [t.project, t.version, t.factory],
    foreignColumns: [
      projectVersions.project,
      projectVersions.version,
      projectVersions.factory,
    ],
  });
}
export const tickets = pgTable(
  "tickets",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    project: text().notNull(),
    version: integer().notNull(),
    factory: text().notNull(),
    eventId: text("event_id").notNull(),
    delivery: text().notNull(),
    request: jsonb().notNull(),
  },
  (t) => [
    unique().on(t.project, t.eventId),
    assignment(t),
    unique().on(t.project, t.delivery),
  ],
);
export const runs = pgTable(
  "runs",
  {
    id: integer()
      .primaryKey()
      .references(() => tickets.id),
    revision: text()
      .notNull()
      .references(() => deployments.revision),
    created: millis("created").notNull(),
    due: millis("due"),
    state: jsonb().notNull(),
  },
  (t) => [
    index("pending_runs")
      .on(t.due)
      .where(sql`${t.due} is not null`),
  ],
);

export const deliveries = pgTable(
  "deliveries",
  {
    id: integer().primaryKey().generatedByDefaultAsIdentity(),
    project: text().notNull(),
    version: integer().notNull(),
    factory: text().notNull(),
    revision: text()
      .notNull()
      .references(() => deployments.revision),
    delivery: text().notNull(),
    received: millis("received").notNull(),
    event: text(),
    eventKey: text("event_key"),
    status: text().notNull(),
    reason: text(),
    attempts: integer().notNull().default(0),
    duplicates: integer().notNull().default(0),
    due: millis("due"),
    claim: text(),
    payload: bytes(),
    credentials: bytes(),
    run: integer().references(() => runs.id),
  },
  (t) => [
    assignment(t),
    unique().on(t.project, t.delivery),
    index("pending_deliveries")
      .on(t.due)
      .where(sql`${t.due} is not null`),
    index("project_deliveries").on(t.project, t.received),
    index("project_delivery_event").on(t.project, t.eventKey, t.id),
  ],
);
