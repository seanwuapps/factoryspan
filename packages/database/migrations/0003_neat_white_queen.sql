ALTER TABLE "org" ADD COLUMN "intake" "bytea";--> statement-breakpoint
ALTER TABLE "org" ADD COLUMN "repository" jsonb;--> statement-breakpoint
ALTER TABLE "org" ADD COLUMN "setup_complete" boolean DEFAULT false NOT NULL;