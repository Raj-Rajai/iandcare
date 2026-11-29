CREATE TABLE `accessories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`category` text,
	`brand` text,
	`sku` text,
	`hsn` text,
	`gst_rate` integer DEFAULT 18 NOT NULL,
	`qty` integer DEFAULT 0 NOT NULL,
	`purchase_price_paise` integer DEFAULT 0 NOT NULL,
	`selling_price_paise` integer NOT NULL,
	`low_stock` integer DEFAULT 2 NOT NULL,
	`notes` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accessories_sku_uq` ON `accessories` (`sku`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`alt_phone` text,
	`email` text,
	`address` text,
	`state_code` text,
	`gstin` text,
	`dob` text,
	`gender` text,
	`aadhaar_enc` text,
	`aadhaar_hash` text,
	`aadhaar_last4` text,
	`aadhaar_qr_status` text,
	`aadhaar_qr_at` integer,
	`aadhaar_consent_at` integer,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_phone_uq` ON `customers` (`phone`);--> statement-breakpoint
CREATE UNIQUE INDEX `customers_aadhaar_hash_uq` ON `customers` (`aadhaar_hash`);--> statement-breakpoint
CREATE INDEX `customers_name_idx` ON `customers` (`name`);--> statement-breakpoint
CREATE TABLE `employees` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`phone` text,
	`designation` text,
	`joining_date` text,
	`salary_paise` integer,
	`address` text,
	`id_note` text,
	`notes` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invoice_counters` (
	`type` text NOT NULL,
	`fy` text NOT NULL,
	`last_no` integer NOT NULL,
	PRIMARY KEY(`type`, `fy`)
);
--> statement-breakpoint
CREATE TABLE `invoice_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`invoice_id` integer NOT NULL,
	`kind` text NOT NULL,
	`mobile_id` integer,
	`accessory_id` integer,
	`description` text NOT NULL,
	`imei` text,
	`hsn` text,
	`qty` integer NOT NULL,
	`unit_price_paise` integer NOT NULL,
	`discount_paise` integer DEFAULT 0 NOT NULL,
	`gst_rate` integer DEFAULT 0 NOT NULL,
	`margin_scheme` integer DEFAULT false NOT NULL,
	`purchase_price_paise` integer,
	`taxable_paise` integer NOT NULL,
	`cgst_paise` integer DEFAULT 0 NOT NULL,
	`sgst_paise` integer DEFAULT 0 NOT NULL,
	`igst_paise` integer DEFAULT 0 NOT NULL,
	`total_paise` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`mobile_id`) REFERENCES `mobiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`accessory_id`) REFERENCES `accessories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `invoice_items_invoice_idx` ON `invoice_items` (`invoice_id`);--> statement-breakpoint
CREATE TABLE `invoices` (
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
	`sold_by_employee_id` integer,
	`notes` text,
	`status` text DEFAULT 'active' NOT NULL,
	`cancelled_at` integer,
	`cancel_reason` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sold_by_employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_number_uq` ON `invoices` (`number`);--> statement-breakpoint
CREATE INDEX `invoices_customer_idx` ON `invoices` (`customer_id`);--> statement-breakpoint
CREATE INDEX `invoices_date_idx` ON `invoices` (`date`);--> statement-breakpoint
CREATE TABLE `mobiles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`condition` text NOT NULL,
	`brand` text NOT NULL,
	`model` text NOT NULL,
	`ram` text,
	`storage` text,
	`color` text,
	`imei1` text NOT NULL,
	`imei2` text,
	`grade` text,
	`purchase_price_paise` integer NOT NULL,
	`selling_price_paise` integer NOT NULL,
	`hsn` text DEFAULT '8517' NOT NULL,
	`gst_rate` integer DEFAULT 18 NOT NULL,
	`purchase_date` text NOT NULL,
	`supplier` text,
	`seller_customer_id` integer,
	`box_contents` text,
	`warranty` text,
	`notes` text,
	`status` text DEFAULT 'in_stock' NOT NULL,
	`invoice_id` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`seller_customer_id`) REFERENCES `customers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `mobiles_imei1_uq` ON `mobiles` (`imei1`);--> statement-breakpoint
CREATE UNIQUE INDEX `mobiles_imei2_uq` ON `mobiles` (`imei2`);--> statement-breakpoint
CREATE INDEX `mobiles_status_idx` ON `mobiles` (`status`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`shop_name` text NOT NULL,
	`tagline` text,
	`address` text,
	`state_code` text NOT NULL,
	`gstin` text,
	`phone` text,
	`email` text,
	`logo_data_url` text,
	`bank_details` text,
	`upi_id` text,
	`terms` text,
	`letterhead_top_mm` integer DEFAULT 45 NOT NULL,
	`letterhead_bottom_mm` integer DEFAULT 25 NOT NULL,
	`gst_prefix` text DEFAULT 'IC' NOT NULL,
	`non_gst_prefix` text DEFAULT 'EST' NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `stock_movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`accessory_id` integer NOT NULL,
	`change` integer NOT NULL,
	`reason` text NOT NULL,
	`invoice_id` integer,
	`note` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`accessory_id`) REFERENCES `accessories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `stock_movements_accessory_idx` ON `stock_movements` (`accessory_id`);