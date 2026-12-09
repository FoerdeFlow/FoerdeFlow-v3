import type { InvoiceProcessMutation } from '~~/server/types/expandedProcessMutations'

export function htmlEncodeInvoice(entry: InvoiceProcessMutation) {
	if(!entry.organizationItem) {
		throw createError({
			status: 500,
			message: 'Invalid invoice object (no organizationItem)',
		})
	}

	const totals = calculateInvoiceTotals(entry.lines)

	const motionText = '<p>' +
		`Die Organisationseinheit ${escapeHtml(formatOrganizationItem(entry.organizationItem))} ` +
		`stellt ${escapeHtml(entry.buyerName)} ` +
		`„${escapeHtml(entry.title)}“ ` +
		`über ${formatCurrency(totals.totalAmount, 'amount')} in Rechnung ` +
		`(Leistung ${escapeHtml(formatInvoiceServiceDate(entry))}).` +
		'</p>'

	const noteText = entry.note
		? `<p>${escapeHtml(entry.note)}</p>`
		: ''

	const linesText = '<h3>Positionen</h3>' +
		'<table>' +
		'<thead>' +
		'<tr>' +
		'<th>Pos.</th>' +
		'<th>Bezeichnung</th>' +
		'<th>Menge</th>' +
		'<th>Einzelpreis</th>' +
		'<th>USt</th>' +
		'<th>Netto</th>' +
		'</tr>' +
		'</thead>' +
		'<tbody>' +
		entry.lines.map((line) => '<tr>' +
			`<td>${line.ord}</td>` +
			`<td>${escapeHtml(line.name)}</td>` +
			`<td>${formatNumber(line.quantity)} ${escapeHtml(line.unitCode)}</td>` +
			`<td>${formatCurrency(line.unitPrice, 'amount')}</td>` +
			`<td>${escapeHtml(formatInvoiceVat(line.vatCategory, line.vatRate))}</td>` +
			`<td>${formatCurrency(invoiceLineNetAmount(line), 'amount')}</td>` +
			'</tr>').join('') +
		'<tr><th></th><th>Netto</th><th></th><th></th><th></th>' +
		`<th>${formatCurrency(totals.netAmount, 'amount')}</th></tr>` +
		'<tr><th></th><th>Umsatzsteuer</th><th></th><th></th><th></th>' +
		`<th>${formatCurrency(totals.vatAmount, 'amount')}</th></tr>` +
		'<tr><th></th><th>Brutto</th><th></th><th></th><th></th>' +
		`<th>${formatCurrency(totals.totalAmount, 'amount')}</th></tr>` +
		'</tbody>' +
		'</table>'

	return motionText + noteText + linesText
}
