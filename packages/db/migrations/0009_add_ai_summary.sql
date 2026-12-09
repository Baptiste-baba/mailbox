CREATE TYPE "public"."ai_summary_kind" AS ENUM('message', 'conversation');--> statement-breakpoint
CREATE TYPE "public"."ai_summary_outcome" AS ENUM('summarized', 'refused', 'invalid_output');--> statement-breakpoint
CREATE TABLE "ai_summary" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "ai_summary_kind" NOT NULL,
	"message_id" uuid NOT NULL,
	"model" text NOT NULL,
	"prompt_version" integer NOT NULL,
	"outcome" "ai_summary_outcome" NOT NULL,
	"summary" text,
	"expected_of_you" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_summary_cache_key_unique" UNIQUE("message_id","kind","model","prompt_version"),
	CONSTRAINT "ai_summary_text_iff_summarized" CHECK (("ai_summary"."summary" is not null) = ("ai_summary"."outcome" = 'summarized'))
);
--> statement-breakpoint
ALTER TABLE "ai_summary" ADD CONSTRAINT "ai_summary_message_id_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."message"("id") ON DELETE cascade ON UPDATE no action;