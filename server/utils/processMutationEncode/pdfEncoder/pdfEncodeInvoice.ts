import type { InvoiceProcessMutation } from '~~/server/types/expandedProcessMutations'

import { jsPDF } from 'jspdf'

import type { PdfEncoderOptions } from './types'

/**
 * Renders an invoice as a PDF document: for a process, before the invoice is
 * issued, and as the readable version of an issued XRechnung.
 *
 * @param entry - The invoice, with number and seller once it is issued
 * @param options - Layout options
 * @returns The rendered document
 */
export async function pdfEncodeInvoice(entry: InvoiceProcessMutation, options: PdfEncoderOptions = {}) {
	if(!entry.organizationItem) {
		throw createError({
			status: 500,
			message: 'Invalid invoice object (no organizationItem)',
		})
	}

	const totals = calculateInvoiceTotals(entry.lines)
	const heading = entry.number ? `Rechnung ${entry.number}` : 'Rechnung'

	// eslint-disable-next-line new-cap
	const doc = new jsPDF()
	const docWidth = doc.internal.pageSize.getWidth()
	const docHeight = doc.internal.pageSize.getHeight()
	const pageTop = options.document ? 40 : 30
	const pageBottom = docHeight - 30
	const pos = {
		_y: options.document ? 30 : 20,
		_number: 1,
		get y() {
			return this._y
		},
		set y(value) {
			if(value > pageBottom) {
				if(!options.document) {
					doc.setFont('OpenSans', 'normal')
					doc.setFontSize(14)
					doc.text(
						this._number.toString(),
						docWidth / 2, docHeight - 10,
						{ align: 'center' },
					)
				}
				doc.addPage()
				this._number++
				this._y = pageTop

				pdfDrawRunningHeader(doc, heading, [ entry.title ], options.document ? 25 : 15)
				return
			}
			this._y = value
		},
		reserve(height: number) {
			if(this._y > pageTop && this._y + height > pageBottom) {
				this.y = docHeight
			}
		},
		finalize() {
			if(!options.document) {
				doc.setFont('OpenSans', 'normal')
				doc.setFontSize(12)
				doc.text(this._number.toString(), docWidth / 2, docHeight - 10, { align: 'center' })
			}
		},
	}
	const lineHeight = (lines: string[]) => lines.length * doc.getLineHeight() / doc.internal.scaleFactor

	const logoWidth = await pdfDrawLogo(doc, options.organizationItem, pos.y)

	doc.setFont('OpenSans', 'bold')
	doc.setFontSize(24)
	doc.text(heading, 20, pos.y)
	pos.y += 10

	doc.setFont('OpenSans', 'normal')
	doc.setFontSize(18)
	const titleLines = doc.splitTextToSize(entry.title, docWidth - logoWidth - 45) as string[]
	doc.text(titleLines, 20, pos.y)
	pos.y += (titleLines.length - 1) * doc.getLineHeight() / doc.internal.scaleFactor + 14

	const seller = entry.seller
	const sellerLines = seller
		? [
			seller.tradingName,
			seller.name,
			seller.street,
			`${seller.postcode} ${seller.city}`,
			seller.vatId ? `USt-IdNr.: ${seller.vatId}` : '',
			seller.taxNumber ? `Steuernummer: ${seller.taxNumber}` : '',
		].filter(Boolean)
		: [ formatOrganizationItem(entry.organizationItem) ]
	const buyerCountryPrefix = entry.buyerCountry === 'DE' ? '' : `${entry.buyerCountry}-`
	const buyerLines = [
		entry.buyerName,
		entry.buyerStreet ?? '',
		`${buyerCountryPrefix}${entry.buyerPostcode} ${entry.buyerCity}`,
		entry.buyerVatId ? `USt-IdNr.: ${entry.buyerVatId}` : '',
	].filter(Boolean)

	doc.setFont('OpenSans', 'bold')
	doc.setFontSize(12)
	doc.text('Rechnungssteller', 20, pos.y)
	doc.text('Rechnungsempfänger', docWidth / 2, pos.y)
	pos.y += 6
	doc.setFont('OpenSans', 'normal')
	doc.text(sellerLines, 20, pos.y)
	doc.text(buyerLines, docWidth / 2, pos.y)
	pos.y += lineHeight(sellerLines.length > buyerLines.length ? sellerLines : buyerLines) + 6

	const facts: [string, string][] = [
		[ 'Rechnungsnummer', entry.number ?? 'wird bei Ausstellung vergeben' ],
		[ 'Rechnungsdatum', entry.issueDate ? formatDate(entry.issueDate, 'compact') : 'Tag der Ausstellung' ],
		[ 'Leistung', formatInvoiceServiceDate(entry) ],
		[ 'Käuferreferenz', entry.buyerReference ],
		...entry.orderReference ? [ [ 'Bestellnummer', entry.orderReference ] as [string, string] ] : [],
	]
	for(const [ label, value ] of facts) {
		doc.setFont('OpenSans', 'bold')
		doc.text(`${label}:`, 20, pos.y)
		doc.setFont('OpenSans', 'normal')
		doc.text(value, 70, pos.y)
		pos.y += 6
	}
	pos.y += 6

	if(entry.note) {
		const noteLines = doc.splitTextToSize(entry.note, docWidth - 40) as string[]
		pos.reserve(lineHeight(noteLines))
		doc.text(noteLines, 20, pos.y)
		pos.y += lineHeight(noteLines) + 6
	}

	const columns = {
		ord: 12,
		name: 24,
		quantity: docWidth - 90,
		price: docWidth - 62,
		vat: docWidth - 52,
		net: docWidth - 12,
	}

	pos.reserve(21)
	doc.rect(10, pos.y - 6, docWidth - 20, 9)
	doc.setFont('OpenSans', 'bold')
	doc.setFontSize(10)
	doc.text('Pos.', columns.ord, pos.y)
	doc.text('Bezeichnung', columns.name, pos.y)
	doc.text('Menge', columns.quantity, pos.y, { align: 'right' })
	doc.text('Preis', columns.price, pos.y, { align: 'right' })
	doc.text('USt', columns.vat, pos.y)
	doc.text('Netto', columns.net, pos.y, { align: 'right' })
	pos.y += 9

	doc.setFont('OpenSans', 'normal')
	for(const line of entry.lines) {
		const text = [ line.name, ...line.description ? [ line.description ] : [] ].join('\n')
		const nameLines = doc.splitTextToSize(text, columns.quantity - columns.name - 22) as string[]
		const height = lineHeight(nameLines)
		pos.reserve(height + 3)
		doc.rect(10, pos.y - 6, docWidth - 20, height + 3)
		doc.text(line.ord.toString(), columns.ord, pos.y)
		doc.text(nameLines, columns.name, pos.y)
		doc.text(`${formatNumber(line.quantity)} ${line.unitCode}`, columns.quantity, pos.y, { align: 'right' })
		doc.text(formatCurrency(line.unitPrice, 'amount'), columns.price, pos.y, { align: 'right' })
		doc.text(formatInvoiceVat(line.vatCategory, line.vatRate), columns.vat, pos.y)
		doc.text(formatCurrency(invoiceLineNetAmount(line), 'amount'), columns.net, pos.y, { align: 'right' })
		pos.y += height + 3
	}
	pos.y += 4

	const sums: [string, number][] = [
		[ 'Summe netto', totals.netAmount ],
		...totals.breakdown.map((group): [string, number] => [
			`Umsatzsteuer ${formatInvoiceVat(group.category, group.rate)} auf ` +
				formatCurrency(group.taxableAmount, 'amount'),
			group.taxAmount,
		]),
		[ 'Rechnungsbetrag', totals.totalAmount ],
	]
	pos.reserve(sums.length * 6)
	sums.forEach(([ label, amount ], index) => {
		doc.setFont('OpenSans', index === sums.length - 1 ? 'bold' : 'normal')
		doc.text(label, columns.vat - 10, pos.y, { align: 'right' })
		doc.text(formatCurrency(amount, 'amount'), columns.net, pos.y, { align: 'right' })
		pos.y += 6
	})
	pos.y += 6

	doc.setFont('OpenSans', 'normal')
	doc.setFontSize(11)
	const paymentText = [
		entry.vatExemptionReason ? `Hinweis zur Umsatzsteuer: ${entry.vatExemptionReason}` : '',
		entry.dueDate
			? `Zahlbar bis ${formatDate(entry.dueDate, 'compact')}.`
			: `Zahlbar innerhalb von ${entry.paymentTermDays} Tagen nach Rechnungsdatum.`,
		entry.paymentTerms ?? '',
		entry.bankAccount
			? 'Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer auf das Konto ' +
				`IBAN ${formatIban(entry.bankAccount.iban)} (${entry.bankAccount.name}).`
			: '',
		seller ? `Bei Fragen: ${seller.contactName}, ${seller.contactPhone}, ${seller.contactEmail}` : '',
	].filter(Boolean).join('\n')
	const paymentLines = doc.splitTextToSize(paymentText, docWidth - 40) as string[]
	pos.reserve(lineHeight(paymentLines))
	doc.text(paymentLines, 20, pos.y)
	pos.y += lineHeight(paymentLines) + 10

	if(options.signature) {
		pdfDrawSignatureBlock(doc, pos, options.signature)
	}

	pos.finalize()
	return doc
}
