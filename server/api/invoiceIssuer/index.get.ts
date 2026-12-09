import { z } from 'zod'

/**
 * Provides what the invoice form of a process needs to know about the issuer:
 * the bank accounts the unit may have invoices paid to and the data of the
 * seller from the settings, so that missing details show up before the process
 * is started.
 *
 * Kept apart from `/api/bankAccounts`, which only the treasurers may read, and
 * from `/api/settings`, which leaves out the invoice contact.
 */
export default defineEventHandler(async (event) => {
	const query = await getValidatedQuery(event, async (data) => await z.object({
		organizationItem: idSchema,
	}).parseAsync(data))

	if(!hasPermission('invoices.read', { organizationItem: query.organizationItem })) {
		await checkPermission(
			'workflowProcesses.create',
			{ organizationItem: query.organizationItem },
			{ exactScopeMatch: true },
		)
	}

	const database = useDatabase()
	const accounts = await readInvoicePayeeAccounts(database, query.organizationItem)
	const { tradingName: _tradingName, ...seller } = await readInvoiceSeller(database, '')

	return { accounts, seller }
})
