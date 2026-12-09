/**
 * Calculation and business rules of outgoing invoices (XRechnung, EN 16931).
 *
 * Shared between the form, which shows the totals and the open problems while
 * the invoice is being written, and the server, which stores the totals and
 * refuses an invoice that would not pass the validation of the recipient.
 * Amounts are calculated in whole cents, so that both arrive at exactly the
 * same figures.
 */

export const invoiceVatCategories = [ 'S', 'E', 'O' ] as const
export type InvoiceVatCategory = typeof invoiceVatCategories[number]

/** The VAT rates of category S, in percent. */
export const invoiceStandardVatRates = [ 19, 7 ] as const

/** A curated selection of UN/ECE Recommendation 20 unit codes. */
export const invoiceUnitCodes = [
	'C62',
	'H87',
	'HUR',
	'DAY',
	'WEE',
	'MON',
	'ANN',
	'LS',
	'SET',
	'KGM',
	'MTR',
	'LTR',
	'KMT',
] as const
export type InvoiceUnitCode = typeof invoiceUnitCodes[number]

/**
 * The schemes of an electronic address (BT-34, BT-49): an email address, a
 * Leitweg-ID and a German VAT identifier.
 */
export const invoiceElectronicAddressSchemes = [ 'EM', '0204', '9930' ] as const
export type InvoiceElectronicAddressScheme = typeof invoiceElectronicAddressSchemes[number]

/** The VATEX codes an exemption reason (BT-121) may carry. */
export const invoiceExemptionReasonCodes = {
	E: [ 'VATEX-EU-132', 'VATEX-EU-143', 'VATEX-EU-148', 'VATEX-EU-309' ],
	O: [ 'VATEX-EU-O' ],
} as const

export interface InvoiceLineAmounts {
	quantity: number
	unitPrice: number
	vatCategory: InvoiceVatCategory
	vatRate: number | null
}

export interface InvoiceVatBreakdown {
	category: InvoiceVatCategory
	rate: number | null
	taxableAmount: number
	taxAmount: number
}

export interface InvoiceTotals {
	/** Sum of the line net amounts (BT-106), equal to the amount without VAT (BT-109). */
	netAmount: number
	/** Total VAT (BT-110). */
	vatAmount: number
	/** Amount with VAT (BT-112), equal to the amount due (BT-115). */
	totalAmount: number
	/** VAT breakdown (BG-23), one entry per category and rate. */
	breakdown: InvoiceVatBreakdown[]
}

/**
 * Calculates the net amount of a line (BT-131) in cents.
 *
 * @param line - The line
 * @returns Quantity times net price, rounded to whole cents
 */
export function invoiceLineNetCents(line: Pick<InvoiceLineAmounts, 'quantity' | 'unitPrice'>) {
	return Math.round(Math.round(line.quantity * 1000) * Math.round(line.unitPrice * 100) / 1000)
}

/**
 * Calculates the net amount of a line (BT-131).
 *
 * @param line - The line
 * @returns Quantity times net price, rounded to two decimals
 */
export function invoiceLineNetAmount(line: Pick<InvoiceLineAmounts, 'quantity' | 'unitPrice'>) {
	return invoiceLineNetCents(line) / 100
}

/**
 * Calculates the totals and the VAT breakdown of an invoice.
 *
 * The VAT of a category is calculated once on the sum of its lines, as
 * EN 16931 requires (BR-CO-17), not per line.
 *
 * @param lines - The lines of the invoice
 * @returns The totals
 */
export function calculateInvoiceTotals(lines: InvoiceLineAmounts[]): InvoiceTotals {
	const groups = new Map<string, { category: InvoiceVatCategory, rate: number | null, taxable: number }>()
	for(const line of lines) {
		const rate = line.vatCategory === 'O' ? null : line.vatCategory === 'E' ? 0 : line.vatRate
		const key = `${line.vatCategory}:${rate ?? ''}`
		const group = groups.get(key) ?? { category: line.vatCategory, rate, taxable: 0 }
		group.taxable += invoiceLineNetCents(line)
		groups.set(key, group)
	}

	const breakdown = [ ...groups.values() ].map((group) => ({
		category: group.category,
		rate: group.rate,
		taxable: group.taxable,
		tax: group.category === 'S' ? Math.round(group.taxable * (group.rate ?? 0) / 100) : 0,
	}))
	const net = breakdown.reduce((sum, group) => sum + group.taxable, 0)
	const vat = breakdown.reduce((sum, group) => sum + group.tax, 0)

	return {
		netAmount: net / 100,
		vatAmount: vat / 100,
		totalAmount: (net + vat) / 100,
		breakdown: breakdown.map((group) => ({
			category: group.category,
			rate: group.rate,
			taxableAmount: group.taxable / 100,
			taxAmount: group.tax / 100,
		})),
	}
}

/**
 * Calculates the due date of an invoice.
 *
 * @param issueDate - The issue date
 * @param days - The payment term in days
 * @returns The due date
 */
export function invoiceDueDate(issueDate: Date, days: number) {
	const dueDate = new Date(issueDate)
	dueDate.setDate(dueDate.getDate() + days)
	return dueDate
}

/**
 * Formats the number of an invoice.
 *
 * @param prefix - The prefix from the settings, `RE` if empty
 * @param year - The year the invoice is issued in
 * @param counter - The running number within the year
 * @returns The invoice number, for example `RE-2026-0001`
 */
export function formatInvoiceNumber(prefix: string, year: number, counter: number) {
	return `${prefix || 'RE'}-${year}-${String(counter).padStart(4, '0')}`
}

/**
 * The data of the seller as it is copied into an invoice when it is issued.
 */
export interface InvoiceSeller {
	/** Trading name (BT-28): the organization unit that issues the invoice. */
	tradingName: string
	/** Legal name (BT-27). */
	name: string
	/** Additional legal information (BT-33). */
	legalForm: string
	/** Seller identifier (BT-29). */
	identifier: string
	vatId: string
	taxNumber: string
	street: string
	postcode: string
	city: string
	country: string
	electronicAddressScheme: string
	electronicAddress: string
	contactName: string
	contactPhone: string
	contactEmail: string
}

export interface InvoiceRuleData {
	buyerReference: string
	buyerName: string
	buyerPostcode: string
	buyerCity: string
	buyerCountry: string
	buyerElectronicAddress: string
	buyerVatId?: string | null
	deliveryDate?: Date | string | null
	periodStartDate?: Date | string | null
	periodEndDate?: Date | string | null
	vatExemptionReason?: string | null
	lines: InvoiceLineAmounts[]
}

const blank = (value: string | null | undefined) => !value?.trim()

/**
 * Lists the problems with the lines of an invoice and their VAT.
 *
 * @param invoice - The invoice
 * @returns A message per problem, empty if there are none
 */
export function invoiceLineViolations(
	invoice: Pick<InvoiceRuleData, 'lines' | 'vatExemptionReason' | 'buyerVatId'>,
) {
	const violations: string[] = []
	const categories = new Set(invoice.lines.map((line) => line.vatCategory))

	if(invoice.lines.length === 0) {
		violations.push('Die Rechnung braucht mindestens eine Position.')
	}
	if(categories.has('O') && categories.size > 1) {
		violations.push('Nicht steuerbare Positionen dürfen nicht mit anderen Steuerkategorien ' +
			'gemischt werden.')
	}
	if((categories.has('E') || categories.has('O')) && blank(invoice.vatExemptionReason)) {
		violations.push('Für befreite oder nicht steuerbare Positionen fehlt der Befreiungsgrund.')
	}
	if(categories.has('O') && !blank(invoice.buyerVatId)) {
		violations.push('Eine nicht steuerbare Rechnung darf keine USt-IdNr. des Käufers enthalten.')
	}
	if(invoice.lines.some((line) => line.vatCategory === 'S' &&
		!invoiceStandardVatRates.some((rate) => rate === line.vatRate))) {
		violations.push(`Der Steuersatz muss ${invoiceStandardVatRates.join(' % oder ')} % betragen.`)
	}
	if(invoice.lines.some((line) => line.quantity <= 0)) {
		violations.push('Die Menge einer Position muss größer als null sein.')
	}
	if(invoice.lines.length > 0 && calculateInvoiceTotals(invoice.lines).totalAmount <= 0) {
		violations.push('Der Rechnungsbetrag muss größer als null sein.')
	}

	return violations
}

/**
 * Lists the problems with the buyer of an invoice.
 *
 * @param invoice - The invoice
 * @returns A message per problem, empty if there are none
 */
export function invoiceBuyerViolations(invoice: Pick<InvoiceRuleData,
	'buyerReference' | 'buyerName' | 'buyerPostcode' | 'buyerCity' | 'buyerCountry' | 'buyerElectronicAddress'>) {
	const violations: string[] = []

	if(blank(invoice.buyerReference)) {
		violations.push('Die Käuferreferenz (Leitweg-ID) fehlt.')
	}
	if(blank(invoice.buyerName)) {
		violations.push('Der Name des Käufers fehlt.')
	}
	if(blank(invoice.buyerPostcode) || blank(invoice.buyerCity)) {
		violations.push('Postleitzahl und Ort des Käufers fehlen.')
	}
	if(!/^[A-Z]{2}$/.test(invoice.buyerCountry)) {
		violations.push('Der Ländercode des Käufers ist ungültig.')
	}
	if(blank(invoice.buyerElectronicAddress)) {
		violations.push('Die elektronische Adresse des Käufers fehlt.')
	}

	return violations
}

/**
 * Lists the problems with the date of the service an invoice is for, which
 * § 14 UStG requires on every invoice.
 *
 * @param invoice - The invoice
 * @returns A message per problem, empty if there are none
 */
export function invoiceServiceDateViolations(invoice: Pick<InvoiceRuleData,
	'deliveryDate' | 'periodStartDate' | 'periodEndDate'>) {
	const violations: string[] = []

	if(!invoice.deliveryDate && !(invoice.periodStartDate && invoice.periodEndDate)) {
		violations.push('Leistungsdatum oder Leistungszeitraum fehlen.')
	}
	if(Boolean(invoice.periodStartDate) !== Boolean(invoice.periodEndDate)) {
		violations.push('Der Leistungszeitraum braucht Beginn und Ende.')
	} else if(invoice.periodStartDate && invoice.periodEndDate &&
		new Date(invoice.periodEndDate) < new Date(invoice.periodStartDate)) {
		violations.push('Der Leistungszeitraum endet vor seinem Beginn.')
	}

	return violations
}

/**
 * Lists the problems that keep the data of an invoice from being a valid
 * XRechnung, apart from the seller.
 *
 * @param invoice - The invoice
 * @returns A message per problem, empty if there are none
 */
export function invoiceDataViolations(invoice: InvoiceRuleData) {
	return [
		...invoiceLineViolations(invoice),
		...invoiceBuyerViolations(invoice),
		...invoiceServiceDateViolations(invoice),
	]
}

/**
 * Lists the problems with the data of the seller that keep an invoice from
 * being a valid XRechnung.
 *
 * @param seller - The seller
 * @param categories - The VAT categories the invoice uses
 * @returns A message per problem, empty if there are none
 */
export function invoiceSellerViolations(
	seller: Omit<InvoiceSeller, 'tradingName'>,
	categories: Iterable<InvoiceVatCategory>,
) {
	const violations: string[] = []
	const used = new Set(categories)
	const vatIdWritten = !blank(seller.vatId) && !used.has('O')

	if(blank(seller.name)) {
		violations.push('Der Name des Anbieters fehlt in den Einstellungen.')
	}
	if(blank(seller.postcode) || blank(seller.city)) {
		violations.push('Postleitzahl und Ort des Rechnungsstellers fehlen in den Einstellungen.')
	}
	if(!/^[A-Z]{2}$/.test(seller.country)) {
		violations.push('Der Ländercode des Rechnungsstellers ist ungültig.')
	}
	if(blank(seller.electronicAddress)) {
		violations.push('Die elektronische Adresse des Rechnungsstellers fehlt in den Einstellungen.')
	}
	if(blank(seller.contactName) || blank(seller.contactPhone) || blank(seller.contactEmail)) {
		violations.push('Name, Telefon und E-Mail des Rechnungskontakts fehlen in den Einstellungen.')
	}
	if((used.has('S') || used.has('E')) && blank(seller.vatId) && blank(seller.taxNumber)) {
		violations.push('Für steuerpflichtige oder befreite Rechnungen fehlen USt-IdNr. oder Steuernummer.')
	}
	if(!vatIdWritten && blank(seller.identifier)) {
		violations.push('Ohne USt-IdNr. auf der Rechnung braucht der Rechnungssteller eine Kennung (BT-29).')
	}

	return violations
}

/**
 * Describes the VAT of a line or a group of the breakdown.
 *
 * @param category - The VAT category
 * @param rate - The VAT rate, for category S
 * @returns For example `19 %`, `steuerbefreit` or `nicht steuerbar`
 */
export function formatInvoiceVat(category: InvoiceVatCategory, rate: number | null) {
	switch(category) {
		case 'S':
			return `${rate ?? 0} %`
		case 'E':
			return 'steuerbefreit'
		case 'O':
			return 'nicht steuerbar'
	}
}

/**
 * Describes when the invoiced service was rendered.
 *
 * @param invoice - The invoice
 * @returns The delivery date or the period
 */
export function formatInvoiceServiceDate(invoice: {
	deliveryDate: string | Date | null
	periodStartDate: string | Date | null
	periodEndDate: string | Date | null
}) {
	if(invoice.periodStartDate && invoice.periodEndDate) {
		return [
			formatDate(invoice.periodStartDate, 'compact'),
			formatDate(invoice.periodEndDate, 'compact'),
		].join(' – ')
	}
	return formatDate(invoice.deliveryDate, 'compact')
}
