import { relations, sql } from 'drizzle-orm'
import {
	check,
	date,
	integer,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	timestamp,
	unique,
	uuid,
	varchar,
} from 'drizzle-orm/pg-core'

import type { InvoiceSeller } from '../../shared/utils/invoice'

import { bankAccounts } from './bankAccount'
import { organizationItems } from './organizationItem'

export const invoiceTypes = pgEnum('invoice_types', [
	'invoice',
])

export const invoiceVatCategoryEnum = pgEnum('invoice_vat_categories', [
	'S',
	'E',
	'O',
])

/**
 * Outgoing invoices, issued as XRechnung.
 *
 * An invoice is only ever created by a process and never changed afterwards.
 * The data of the seller and the bank details are therefore copied into it
 * when it is issued, so that a later change of the settings or of the account
 * does not alter an invoice that has already been sent.
 */
export const invoices = pgTable('invoices', {
	id: uuid().notNull().primaryKey().defaultRandom(),
	organizationItem: uuid().notNull().references(() => organizationItems.id),
	bankAccount: uuid().notNull().references(() => bankAccounts.id),
	number: varchar({ length: 32 }).notNull(),
	type: invoiceTypes().notNull().default('invoice'),
	issueDate: date().notNull(),
	dueDate: date().notNull(),
	paymentTermDays: integer().notNull(),
	paymentTerms: varchar({ length: 1024 }),
	title: varchar({ length: 256 }).notNull(),
	note: varchar({ length: 1024 }),
	// Leitweg-ID of a public buyer, otherwise a reference the buyer asked for.
	buyerReference: varchar({ length: 256 }).notNull(),
	orderReference: varchar({ length: 256 }),
	deliveryDate: date(),
	periodStartDate: date(),
	periodEndDate: date(),
	buyerName: varchar({ length: 256 }).notNull(),
	buyerStreet: varchar({ length: 256 }),
	buyerPostcode: varchar({ length: 16 }).notNull(),
	buyerCity: varchar({ length: 256 }).notNull(),
	buyerCountry: varchar({ length: 2 }).notNull().default('DE'),
	buyerElectronicAddressScheme: varchar({ length: 8 }).notNull(),
	buyerElectronicAddress: varchar({ length: 256 }).notNull(),
	buyerVatId: varchar({ length: 32 }),
	vatExemptionReasonCode: varchar({ length: 32 }),
	vatExemptionReason: varchar({ length: 1024 }),
	seller: jsonb().$type<InvoiceSeller>().notNull(),
	payeeIban: varchar({ length: 34 }).notNull(),
	payeeName: varchar({ length: 256 }).notNull(),
	netAmount: numeric({ precision: 16, scale: 2, mode: 'number' }).notNull(),
	vatAmount: numeric({ precision: 16, scale: 2, mode: 'number' }).notNull(),
	totalAmount: numeric({ precision: 16, scale: 2, mode: 'number' }).notNull(),
	createdAt: timestamp().notNull().defaultNow(),
}, (table) => [
	unique('invoice_number_unique').on(table.number),
	check(
		'invoice_valid_period',
		sql`(
			${table.periodStartDate} IS NULL AND ${table.periodEndDate} IS NULL
		) OR (
			${table.periodStartDate} IS NOT NULL AND
			${table.periodEndDate} IS NOT NULL AND
			${table.periodEndDate} >= ${table.periodStartDate}
		)`,
	),
	check(
		'invoice_valid_total',
		sql`${table.totalAmount} = ${table.netAmount} + ${table.vatAmount} AND ${table.totalAmount} > 0`,
	),
])

export const invoiceLines = pgTable('invoice_lines', {
	id: uuid().notNull().primaryKey().defaultRandom(),
	invoice: uuid().notNull().references(() => invoices.id, { onDelete: 'cascade' }),
	ord: integer().notNull(),
	name: varchar({ length: 256 }).notNull(),
	description: varchar({ length: 1024 }),
	quantity: numeric({ precision: 14, scale: 3, mode: 'number' }).notNull(),
	unitCode: varchar({ length: 3 }).notNull(),
	unitPrice: numeric({ precision: 16, scale: 2, mode: 'number' }).notNull(),
	netAmount: numeric({ precision: 16, scale: 2, mode: 'number' }).notNull(),
	vatCategory: invoiceVatCategoryEnum().notNull(),
	vatRate: numeric({ precision: 5, scale: 2, mode: 'number' }),
}, (table) => [
	unique('invoice_line_ord_unique').on(table.invoice, table.ord),
	check('invoice_line_quantity_positive', sql`${table.quantity} > 0`),
	check('invoice_line_price_nonnegative', sql`${table.unitPrice} >= 0`),
	check(
		'invoice_line_valid_rate',
		sql`(
			${table.vatCategory} = 'S' AND ${table.vatRate} > 0
		) OR (
			${table.vatCategory} = 'E' AND ${table.vatRate} = 0
		) OR (
			${table.vatCategory} = 'O' AND ${table.vatRate} IS NULL
		)`,
	),
])

/**
 * The last number handed out per year. Incrementing the row within the
 * transaction that issues an invoice locks it until the transaction ends, so
 * the numbers stay without gaps even when two processes finish at once.
 */
export const invoiceNumberCounters = pgTable('invoice_number_counters', {
	year: integer().notNull().primaryKey(),
	lastNumber: integer().notNull(),
})

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
	organizationItem: one(organizationItems, {
		fields: [ invoices.organizationItem ],
		references: [ organizationItems.id ],
	}),
	bankAccount: one(bankAccounts, {
		fields: [ invoices.bankAccount ],
		references: [ bankAccounts.id ],
	}),
	lines: many(invoiceLines),
}))

export const invoiceLinesRelations = relations(invoiceLines, ({ one }) => ({
	invoice: one(invoices, {
		fields: [ invoiceLines.invoice ],
		references: [ invoices.id ],
	}),
}))
