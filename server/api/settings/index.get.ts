/**
 * Liefert die Einstellungen der Instanz.
 *
 * Bewusst ohne Berechtigungsprüfung: die Angaben erscheinen im Impressum sowie
 * in der Datenschutz- und Barrierefreiheitserklärung und müssen deshalb auch
 * ohne Anmeldung abrufbar sein. Ausgenommen ist der Rechnungskontakt: er nennt
 * eine Person und wird nur mit Leserecht auf die Einstellungen ausgeliefert.
 */
export default defineEventHandler(async () => {
	const database = useDatabase()

	const existing = await database.query.settings.findFirst()
	if(existing) return withoutPrivateFields(existing)

	// Die Zeile legt die Migration an. Fehlt sie doch, wird sie hier mit
	// Leerwerten ergänzt, damit die Seiten weiterhin ausgeliefert werden.
	await database
		.insert(settings)
		.values({ id: 1 })
		.onConflictDoNothing()

	const created = await database.query.settings.findFirst()
	if(!created) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Einstellungen konnten nicht geladen werden',
		})
	}
	return withoutPrivateFields(created)
})

function withoutPrivateFields<T extends typeof settings.$inferSelect>(row: T): T {
	if(hasPermission('settings.read') || hasPermission('settings.update')) return row
	return { ...row, invoiceContactName: '', invoiceContactPhone: '', invoiceContactEmail: '' }
}
