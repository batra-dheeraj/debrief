CREATE TABLE "transcription_usage" (
	"user_id" text PRIMARY KEY NOT NULL,
	"used_ms" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "transcripts" ADD COLUMN "reserved_ms" integer;--> statement-breakpoint
ALTER TABLE "transcription_usage" ADD CONSTRAINT "transcription_usage_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;