import { createUpdateSchema } from 'drizzle-zod'
import z from 'zod'

export default defineEventHandler(async (event) => {
	await checkPermission('settings.update')

	const database = useDatabase()

	const body = await readValidatedBody(event, async (data) =>
		await createUpdateSchema(settings).omit({ id: true }).extend({
			sellerCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
			sellerElectronicAddressScheme: z.enum(invoiceElectronicAddressSchemes).optional(),
		}).parseAsync(data))

	// Als Upsert, damit das Speichern auch dann gelingt, wenn die Zeile fehlt.
	await database
		.insert(settings)
		.values({ ...body, id: 1 })
		.onConflictDoUpdate({
			target: settings.id,
			set: body,
		})
})
