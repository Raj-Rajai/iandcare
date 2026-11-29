-- v2: employees removed. SQLite can't DROP a column that has a foreign key, so `invoices`
-- is rebuilt without `sold_by_employee_id`. The libsql migrator turns foreign keys off
-- around the batch, so the rebuild keeps invoice_items' references intact.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_invoices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`number` text NOT NULL,
	`type` text NOT NULL,
	`fy` text NOT NULL,
	`seq` integer NOT NULL,
	`date` text NOT NULL,
	`customer_id` integer NOT NULL,
	`customer_name` text NOT NULL,
	`customer_phone` text NOT NULL,
	`customer_address` text,
	`customer_gstin` text,
	`customer_state_code` text,
	`place_of_supply` text,
	`supply_type` text NOT NULL,
	`gross_paise` integer NOT NULL,
	`discount_paise` integer DEFAULT 0 NOT NULL,
	`taxable_paise` integer NOT NULL,
	`cgst_paise` integer DEFAULT 0 NOT NULL,
	`sgst_paise` integer DEFAULT 0 NOT NULL,
	`igst_paise` integer DEFAULT 0 NOT NULL,
	`margin_tax_paise` integer DEFAULT 0 NOT NULL,
	`round_off_paise` integer DEFAULT 0 NOT NULL,
	`total_paise` integer NOT NULL,
	`payment_mode` text NOT NULL,
	`payment_note` text,
	`notes` text,
	`status` text DEFAULT 'active' NOT NULL,
	`cancelled_at` integer,
	`cancel_reason` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_invoices` (`id`, `number`, `type`, `fy`, `seq`, `date`, `customer_id`, `customer_name`, `customer_phone`, `customer_address`, `customer_gstin`, `customer_state_code`, `place_of_supply`, `supply_type`, `gross_paise`, `discount_paise`, `taxable_paise`, `cgst_paise`, `sgst_paise`, `igst_paise`, `margin_tax_paise`, `round_off_paise`, `total_paise`, `payment_mode`, `payment_note`, `notes`, `status`, `cancelled_at`, `cancel_reason`, `created_at`, `updated_at`)
SELECT `id`, `number`, `type`, `fy`, `seq`, `date`, `customer_id`, `customer_name`, `customer_phone`, `customer_address`, `customer_gstin`, `customer_state_code`, `place_of_supply`, `supply_type`, `gross_paise`, `discount_paise`, `taxable_paise`, `cgst_paise`, `sgst_paise`, `igst_paise`, `margin_tax_paise`, `round_off_paise`, `total_paise`, `payment_mode`, `payment_note`, `notes`, `status`, `cancelled_at`, `cancel_reason`, `created_at`, `updated_at` FROM `invoices`;
--> statement-breakpoint
DROP TABLE `invoices`;--> statement-breakpoint
ALTER TABLE `__new_invoices` RENAME TO `invoices`;--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_number_uq` ON `invoices` (`number`);--> statement-breakpoint
CREATE INDEX `invoices_customer_idx` ON `invoices` (`customer_id`);--> statement-breakpoint
CREATE INDEX `invoices_date_idx` ON `invoices` (`date`);--> statement-breakpoint
DROP TABLE `employees`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `settings` ADD `label_width_mm` integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `label_height_mm` integer DEFAULT 25 NOT NULL;
