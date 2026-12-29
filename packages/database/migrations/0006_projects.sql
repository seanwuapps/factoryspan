CREATE TABLE "project_versions" (
	"project" text NOT NULL,
	"version" integer NOT NULL,
	"factory" text NOT NULL,
	"created" bigint NOT NULL,
	"config" jsonb NOT NULL,
	CONSTRAINT "project_versions_project_version_pk" PRIMARY KEY("project","version"),
	CONSTRAINT "project_versions_project_version_factory_unique" UNIQUE("project","version","factory")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"credentials" "bytea",
	"received" bigint
);
--> statement-breakpoint
ALTER TABLE "deliveries" DROP CONSTRAINT "deliveries_factory_delivery_unique";--> statement-breakpoint
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_factory_event_id_unique";--> statement-breakpoint
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_factory_delivery_unique";--> statement-breakpoint
ALTER TABLE "deliveries" DROP CONSTRAINT "deliveries_factory_factories_id_fk";
--> statement-breakpoint
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_factory_factories_id_fk";
--> statement-breakpoint
DROP INDEX "factory_deliveries";--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "project" text;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "version" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "credentials" "bytea";--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "project" text;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN "version" integer;--> statement-breakpoint
-- Keep the original UUID so that installed webhook URLs, sealed credentials
-- and queued payloads retain their authenticated identity. Each old deployment
-- captures a distinct project context. The current revision sorts last.
CREATE TEMP TABLE legacy_bindings ON COMMIT DROP AS
SELECT d.factory, d.revision, d.created,
       (row_number() OVER (PARTITION BY d.factory ORDER BY d.revision = f.revision, d.created, d.revision))::integer AS version,
       (d.config - 'policy' - 'reviewAll') || jsonb_build_object('description', '') AS config
FROM deployments d JOIN factories f ON f.id = d.factory;
--> statement-breakpoint
INSERT INTO project_versions(project, version, factory, created, config)
SELECT factory, version, factory, created, config FROM legacy_bindings;
--> statement-breakpoint
INSERT INTO projects(id, version, credentials, received)
SELECT f.id, b.version, f.credentials, f.received
FROM factories f JOIN legacy_bindings b ON b.factory = f.id AND b.revision = f.revision;
--> statement-breakpoint
UPDATE tickets t SET project = t.factory, version = b.version
FROM runs r JOIN legacy_bindings b ON b.revision = r.revision
WHERE t.id = r.id AND t.factory = b.factory;
--> statement-breakpoint
-- A partially imported ticket may not have a run yet.
UPDATE tickets t SET project = t.factory, version = p.version
FROM projects p WHERE t.factory = p.id AND t.version IS NULL;
--> statement-breakpoint
UPDATE deliveries d SET project = d.factory, version = b.version,
    credentials = CASE WHEN d.payload IS NOT NULL THEN p.credentials END
FROM legacy_bindings b JOIN projects p ON p.id = b.factory
WHERE d.factory = b.factory AND d.revision = b.revision;
--> statement-breakpoint
ALTER TABLE tickets ALTER COLUMN project SET NOT NULL, ALTER COLUMN version SET NOT NULL;
--> statement-breakpoint
ALTER TABLE deliveries ALTER COLUMN project SET NOT NULL, ALTER COLUMN version SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "project_versions" ADD CONSTRAINT "project_versions_factory_factories_id_fk" FOREIGN KEY ("factory") REFERENCES "factories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_id_version_project_versions_project_version_fk" FOREIGN KEY ("id","version") REFERENCES "project_versions"("project","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_project_version_factory_project_versions_project_version_factory_fk" FOREIGN KEY ("project","version","factory") REFERENCES "project_versions"("project","version","factory") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_project_version_factory_project_versions_project_version_factory_fk" FOREIGN KEY ("project","version","factory") REFERENCES "project_versions"("project","version","factory") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_deliveries" ON "deliveries" USING btree ("project","received");--> statement-breakpoint
ALTER TABLE "factories" DROP COLUMN "credentials";--> statement-breakpoint
ALTER TABLE "factories" DROP COLUMN "received";--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_project_delivery_unique" UNIQUE("project","delivery");--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_project_event_id_unique" UNIQUE("project","event_id");--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_project_delivery_unique" UNIQUE("project","delivery");