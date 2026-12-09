import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'

export default defineEventHandler(async (event) => {
	const query = await getValidatedQuery(event, async (data) => await z.object({
		organizationItem: idSchema,
	}).parseAsync(data))

	await checkPermission('invoices.read', { organizationItem: query.organizationItem })

	const database = useDatabase()

	return await database.query.invoices.findMany({
		where: eq(invoices.organizationItem, query.organizationItem),
		columns: {
			id: true,
			number: true,
			issueDate: true,
			dueDate: true,
			title: true,
			buyerName: true,
			netAmount: true,
			totalAmount: true,
		},
		orderBy: [ desc(invoices.issueDate), desc(invoices.number) ],
	})
})
