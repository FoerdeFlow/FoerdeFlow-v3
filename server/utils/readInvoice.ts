import { eq } from 'drizzle-orm'

/**
 * Reads an issued invoice with its lines, after checking that the user may
 * read the invoices of the unit that issued it.
 *
 * @param database - The database to read from
 * @param id - The invoice
 * @returns The invoice
 * @throws When the invoice does not exist or may not be read
 */
export async function readInvoice(database: ReturnType<typeof useDatabase>, id: string) {
	const invoice = await database.query.invoices.findFirst({
		where: eq(invoices.id, id),
		with: {
			organizationItem: {
				columns: { id: true, code: true, name: true },
			},
			bankAccount: {
				columns: { id: true, name: true, iban: true },
			},
			lines: {
				orderBy: (lines, { asc }) => [ asc(lines.ord) ],
			},
		},
	})

	await checkPermission('invoices.read', { organizationItem: invoice?.organizationItem.id })

	if(!invoice) {
		throw createError({
			statusCode: 404,
			statusMessage: 'Rechnung nicht gefunden',
			data: { invoiceId: id },
		})
	}

	return invoice
}

/**
 * Shapes an issued invoice the way the encoders of a process expect it, so
 * that the readable version of an invoice and the one of its process match.
 * The bank details are those that were copied into the invoice.
 *
 * @param invoice - The invoice as read by {@link readInvoice}
 * @returns The invoice for the encoders
 */
export function invoiceEncoderEntry(invoice: Awaited<ReturnType<typeof readInvoice>>) {
	return {
		...invoice,
		bankAccount: { name: invoice.payeeName, iban: invoice.payeeIban },
	}
}
