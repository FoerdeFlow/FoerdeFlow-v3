import { z } from 'zod'

export default defineEventHandler(async (event) => {
	const params = await getValidatedRouterParams(event, async (data) => await z.object({
		invoice: idSchema,
	}).parseAsync(data))

	const invoice = await readInvoice(useDatabase(), params.invoice)
	const xml = buildXRechnungUbl(invoice)

	setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
	setResponseHeader(
		event,
		'Content-Disposition',
		`attachment; filename="XRechnung_${invoice.number.replaceAll(/[^\w.-]/g, '_')}.xml"`,
	)
	return xml
})
