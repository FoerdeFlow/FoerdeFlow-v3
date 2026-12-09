import { z } from 'zod'

export default defineEventHandler(async (event) => {
	const params = await getValidatedRouterParams(event, async (data) => await z.object({
		invoice: idSchema,
	}).parseAsync(data))

	const invoice = await readInvoice(useDatabase(), params.invoice)
	const doc = await pdfEncodeInvoice(invoiceEncoderEntry(invoice), {
		organizationItem: invoice.organizationItem.id,
	})

	setResponseHeader(
		event,
		'Content-Disposition',
		`inline; filename="Rechnung_${invoice.number.replaceAll(/[^\w.-]/g, '_')}.pdf"`,
	)
	return doc.output('blob')
})
