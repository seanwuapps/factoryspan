ALTER TABLE "org" ADD COLUMN "inference_reviewed" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "org" SET "inference_reviewed" = true WHERE "setup_complete";
