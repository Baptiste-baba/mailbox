CREATE TABLE "message_refresh" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "message_refresh_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"mailbox_id" uuid NOT NULL,
	"provider_message_id" text NOT NULL,
	CONSTRAINT "message_refresh_mailbox_message_unique" UNIQUE("mailbox_id","provider_message_id")
);
--> statement-breakpoint
ALTER TABLE "message_refresh" ADD CONSTRAINT "message_refresh_mailbox_id_mailbox_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "public"."mailbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "message_refresh_mailbox_idx" ON "message_refresh" USING btree ("mailbox_id","id");