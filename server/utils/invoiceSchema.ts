import { eq, inArray } from 'drizzle-orm'
import z from 'zod'

const optionalText = (max: number) => z.string().trim().max(max)
	.transform((value) => value || null)
	.nullable()

/**
 * The data of an outgoing invoice as it is submitted with a process.
 *
 * Number, issue date and due date are deliberately missing: they are assigned
 * when the process completes and the invoice is actually issued.
 */
export const invoiceCreateSchema = z.strictObject({
	bankAccount: z.uuid(),
	title: z.string().trim().min(1).max(256),
	note: optionalText(1024),
	buyerReference: z.string().trim().min(1).max(256),
	orderReference: optionalText(256),
	buyerName: z.string().trim().min(1).max(256),
	buyerStreet: optionalText(256),
	buyerPostcode: z.string().trim().min(1).max(16),
	buyerCity: z.string().trim().min(1).max(256),
	buyerCountry: z.string().regex(/^[A-Z]{2}$/),
	buyerElectronicAddressScheme: z.enum(invoiceElectronicAddressSchemes),
	buyerElectronicAddress: z.string().trim().min(1).max(256),
	buyerVatId: optionalText(32),
	deliveryDate: z.coerce.date().nullable(),
	periodStartDate: z.coerce.date().nullable(),
	periodEndDate: z.coerce.date().nullable(),
	paymentTermDays: z.number().int().min(0).max(365),
	paymentTerms: optionalText(1024),
	vatExemptionReasonCode: optionalText(32),
	vatExemptionReason: optionalText(1024),
	lines: z.array(z.strictObject({
		ord: z.number().int().positive(),
		name: z.string().trim().min(1).max(256),
		description: optionalText(1024),
		quantity: z.number().multipleOf(0.001).positive(),
		unitCode: z.enum(invoiceUnitCodes),
		unitPrice: z.number().multipleOf(0.01).nonnegative(),
		vatCategory: z.enum(invoiceVatCategories),
		vatRate: z.number().nullable(),
	})).min(1)
		.refine((lines) => new Set(lines.map((line) => line.ord)).size === lines.length),
}).superRefine((invoice, context) => {
	for(const message of invoiceDataViolations(invoice)) {
		context.addIssue({ code: 'custom', message })
	}
})

export type InvoiceCreateData = z.infer<typeof invoiceCreateSchema>

/**
 * Reads the data of the seller from the settings.
 *
 * @param tx - The transaction to read in
 * @param tradingName - The name of the organization unit issuing the invoice
 * @returns The seller as it is copied into an invoice
 */
export async function readInvoiceSeller(
	tx: ReturnType<typeof useDatabase>,
	tradingName: string,
): Promise<InvoiceSeller> {
	const row = await tx.query.settings.findFirst()

	return {
		tradingName,
		name: row?.providerName ?? '',
		legalForm: row?.providerLegalForm ?? '',
		identifier: row?.sellerIdentifier ?? '',
		vatId: row?.vatId ?? '',
		taxNumber: row?.taxNumber ?? '',
		street: row?.sellerStreet ?? '',
		postcode: row?.sellerPostcode ?? '',
		city: row?.sellerCity ?? '',
		country: row?.sellerCountry ?? 'DE',
		electronicAddressScheme: row?.sellerElectronicAddressScheme ?? 'EM',
		electronicAddress: row?.sellerElectronicAddress ?? '',
		contactName: row?.invoiceContactName ?? '',
		contactPhone: row?.invoiceContactPhone ?? '',
		contactEmail: row?.invoiceContactEmail ?? '',
	}
}

/**
 * Reads the bank accounts an organization unit may have invoices paid to: its
 * own and those of the units above it, since many units have no account of
 * their own.
 *
 * @param tx - The transaction to read in
 * @param organizationItem - The unit issuing the invoice
 * @returns The accounts, the unit's own first
 */
export async function readInvoicePayeeAccounts(
	tx: ReturnType<typeof useDatabase>,
	organizationItem: string,
) {
	const chain: string[] = []
	for(let current: string | null = organizationItem; current && !chain.includes(current);) {
		chain.push(current)
		const item: { parent: string | null } | undefined = await tx.query.organizationItems.findFirst({
			where: eq(organizationItems.id, current),
			columns: { parent: true },
		})
		current = item?.parent ?? null
	}

	const accounts = await tx.query.bankAccounts.findMany({
		where: inArray(bankAccounts.organizationItem, chain),
		with: {
			organizationItem: {
				columns: { id: true, code: true, name: true },
			},
		},
		columns: { id: true, name: true, iban: true, organizationItem: true },
	})

	return accounts.toSorted((a, b) =>
		chain.indexOf(a.organizationItem.id) - chain.indexOf(b.organizationItem.id) ||
		a.name.localeCompare(b.name))
}
