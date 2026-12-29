ALTER TABLE "deliveries" ADD COLUMN "event_key" text;--> statement-breakpoint
CREATE INDEX "project_delivery_event" ON "deliveries" USING btree ("project","event_key","id");