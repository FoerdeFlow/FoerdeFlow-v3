import { z } from 'zod'

export default defineEventHandler(async (event) => {
	const params = await getValidatedRouterParams(event, async (data) => await z.object({
		invoice: idSchema,
	}).parseAsync(data))

	return await readInvoice(useDatabase(), params.invoice)
})
