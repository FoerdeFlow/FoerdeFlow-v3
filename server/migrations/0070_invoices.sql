CREATE TYPE "public"."invoice_types" AS ENUM('invoice');--> statement-breakpoint
CREATE TYPE "public"."invoice_vat_categories" AS ENUM('S', 'E', 'O');--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice" uuid NOT NULL,
	"ord" integer NOT NULL,
	"name" varchar(256) NOT NULL,
	"description" varchar(1024),
	"quantity" numeric(14, 3) NOT NULL,
	"unit_code" varchar(3) NOT NULL,
	"unit_price" numeric(16, 2) NOT NULL,
	"net_amount" numeric(16, 2) NOT NULL,
	"vat_category" "invoice_vat_categories" NOT NULL,
	"vat_rate" numeric(5, 2),
	CONSTRAINT "invoice_line_ord_unique" UNIQUE("invoice","ord"),
	CONSTRAINT "invoice_line_quantity_positive" CHECK ("invoice_lines"."quantity" > 0),
	CONSTRAINT "invoice_line_price_nonnegative" CHECK ("invoice_lines"."unit_price" >= 0),
	CONSTRAINT "invoice_line_valid_rate" CHECK ((
			"invoice_lines"."vat_category" = 'S' AND "invoice_lines"."vat_rate" > 0
		) OR (
			"invoice_lines"."vat_category" = 'E' AND "invoice_lines"."vat_rate" = 0
		) OR (
			"invoice_lines"."vat_category" = 'O' AND "invoice_lines"."vat_rate" IS NULL
		))
);
--> statement-breakpoint
CREATE TABLE "invoice_number_counters" (
	"year" integer PRIMARY KEY NOT NULL,
	"last_number" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_item" uuid NOT NULL,
	"bank_account" uuid NOT NULL,
	"number" varchar(32) NOT NULL,
	"type" "invoice_types" DEFAULT 'invoice' NOT NULL,
	"issue_date" date NOT NULL,
	"due_date" date NOT NULL,
	"payment_term_days" integer NOT NULL,
	"payment_terms" varchar(1024),
	"title" varchar(256) NOT NULL,
	"note" varchar(1024),
	"buyer_reference" varchar(256) NOT NULL,
	"order_reference" varchar(256),
	"delivery_date" date,
	"period_start_date" date,
	"period_end_date" date,
	"buyer_name" varchar(256) NOT NULL,
	"buyer_street" varchar(256),
	"buyer_postcode" varchar(16) NOT NULL,
	"buyer_city" varchar(256) NOT NULL,
	"buyer_country" varchar(2) DEFAULT 'DE' NOT NULL,
	"buyer_electronic_address_scheme" varchar(8) NOT NULL,
	"buyer_electronic_address" varchar(256) NOT NULL,
	"buyer_vat_id" varchar(32),
	"vat_exemption_reason_code" varchar(32),
	"vat_exemption_reason" varchar(1024),
	"seller" jsonb NOT NULL,
	"payee_iban" varchar(34) NOT NULL,
	"payee_name" varchar(256) NOT NULL,
	"net_amount" numeric(16, 2) NOT NULL,
	"vat_amount" numeric(16, 2) NOT NULL,
	"total_amount" numeric(16, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_number_unique" UNIQUE("number"),
	CONSTRAINT "invoice_valid_period" CHECK ((
			"invoices"."period_start_date" IS NULL AND "invoices"."period_end_date" IS NULL
		) OR (
			"invoices"."period_start_date" IS NOT NULL AND
			"invoices"."period_end_date" IS NOT NULL AND
			"invoices"."period_end_date" >= "invoices"."period_start_date"
		)),
	CONSTRAINT "invoice_valid_total" CHECK ("invoices"."total_amount" = "invoices"."net_amount" + "invoices"."vat_amount" AND "invoices"."total_amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "seller_street" varchar(256) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "seller_postcode" varchar(16) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "seller_city" varchar(256) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "seller_country" varchar(2) DEFAULT 'DE' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "tax_number" varchar(64) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "seller_identifier" varchar(256) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "seller_electronic_address_scheme" varchar(8) DEFAULT 'EM' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "seller_electronic_address" varchar(256) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_contact_name" varchar(256) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_contact_phone" varchar(256) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_contact_email" varchar(256) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_number_prefix" varchar(16) DEFAULT 'RE' NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_invoices_id_fk" FOREIGN KEY ("invoice") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organization_item_organization_items_id_fk" FOREIGN KEY ("organization_item") REFERENCES "public"."organization_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_bank_account_bank_accounts_id_fk" FOREIGN KEY ("bank_account") REFERENCES "public"."bank_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
UPDATE "settings" SET "invoice_contact_email" = "contact_email", "invoice_contact_phone" = "contact_phone", "seller_electronic_address" = "contact_email";
