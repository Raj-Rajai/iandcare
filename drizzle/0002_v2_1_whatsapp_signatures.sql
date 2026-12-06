CREATE TABLE `invoice_marks` (
	`invoice_id` integer PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`image_enc` text NOT NULL,
	`consent_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `invoices` ADD `share_token` text;--> statement-breakpoint
-- Give every existing bill its own random link id (32 hex characters).
UPDATE `invoices` SET `share_token` = lower(hex(randomblob(16))) WHERE `share_token` IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_share_token_uq` ON `invoices` (`share_token`);--> statement-breakpoint
ALTER TABLE `settings` ADD `signature_data_url` text;--> statement-breakpoint
ALTER TABLE `settings` ADD `whatsapp_template` text;--> statement-breakpoint
ALTER TABLE `settings` ADD `whatsapp_include_link` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `whatsapp_open_with` text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `customer_mark_mode` text DEFAULT 'signature' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `fingerprint_service_url` text;