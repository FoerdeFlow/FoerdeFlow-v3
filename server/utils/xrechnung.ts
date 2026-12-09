import type { InferSelectModel } from 'drizzle-orm'

import XMLBuilder from 'fast-xml-builder'

type Invoice = InferSelectModel<typeof invoices> & {
	lines: InferSelectModel<typeof invoiceLines>[]
}

const amount = (value: number) => ({ '#text': value.toFixed(2), '@_currencyID': 'EUR' })
const rate = (value: number | null) => String(value ?? 0)
const taxScheme = (companyId: string, scheme: 'VAT' | 'FC') => ({
	'cbc:CompanyID': companyId,
	'cac:TaxScheme': { 'cbc:ID': scheme },
})

/**
 * Builds the party of the seller or the buyer. UBL prescribes the order of the
 * elements, so optional ones are spread in at their place instead of being
 * left out afterwards.
 */
function party(data: {
	endpointScheme: string
	endpoint: string
	identifier?: string
	tradingName?: string
	street: string | null
	city: string
	postcode: string
	country: string
	vatId: string | null
	taxNumber?: string
	registrationName: string
	legalForm?: string
	contact?: { name: string, phone: string, email: string }
}) {
	return {
		'cbc:EndpointID': { '#text': data.endpoint, '@_schemeID': data.endpointScheme },
		...data.identifier ? { 'cac:PartyIdentification': { 'cbc:ID': data.identifier } } : {},
		...data.tradingName ? { 'cac:PartyName': { 'cbc:Name': data.tradingName } } : {},
		'cac:PostalAddress': {
			...data.street ? { 'cbc:StreetName': data.street } : {},
			'cbc:CityName': data.city,
			'cbc:PostalZone': data.postcode,
			'cac:Country': { 'cbc:IdentificationCode': data.country },
		},
		...data.vatId || data.taxNumber
			? {
				'cac:PartyTaxScheme': [
					...data.vatId ? [ taxScheme(data.vatId, 'VAT') ] : [],
					...data.taxNumber ? [ taxScheme(data.taxNumber, 'FC') ] : [],
				],
			}
			: {},
		'cac:PartyLegalEntity': {
			'cbc:RegistrationName': data.registrationName,
			...data.legalForm ? { 'cbc:CompanyLegalForm': data.legalForm } : {},
		},
		...data.contact
			? {
				'cac:Contact': {
					'cbc:Name': data.contact.name,
					'cbc:Telephone': data.contact.phone,
					'cbc:ElectronicMail': data.contact.email,
				},
			}
			: {},
	}
}

/**
 * Renders an issued invoice as XRechnung 3.0 in the UBL syntax.
 *
 * The rules are checked once more before, so that an invoice the recipient
 * would reject is never handed out.
 *
 * @param invoice - The invoice with its lines
 * @returns The XML document
 * @throws When the invoice violates one of the checked rules
 */
export function buildXRechnungUbl(invoice: Invoice) {
	const lines = invoice.lines.toSorted((a, b) => a.ord - b.ord)
	const categories = new Set(lines.map((line) => line.vatCategory))
	const notSubject = categories.has('O')

	const violations = [
		...invoiceDataViolations(invoice),
		...invoiceSellerViolations(invoice.seller, categories),
	]
	if(violations.length > 0) {
		throw createError({
			statusCode: 409,
			statusMessage: 'Die Rechnung erfüllt die Anforderungen der XRechnung nicht',
			data: { violations },
		})
	}

	const totals = calculateInvoiceTotals(lines)
	const seller = invoice.seller
	const exemption = (category: InvoiceVatCategory) => category === 'S'
		? {}
		: {
			...invoice.vatExemptionReasonCode
				? { 'cbc:TaxExemptionReasonCode': invoice.vatExemptionReasonCode }
				: {},
			...invoice.vatExemptionReason ? { 'cbc:TaxExemptionReason': invoice.vatExemptionReason } : {},
		}

	const document = {
		'?xml': { '@_version': '1.0', '@_encoding': 'UTF-8' },
		Invoice: {
			'@_xmlns': 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2',
			'@_xmlns:cac': 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
			'@_xmlns:cbc': 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2',
			'cbc:CustomizationID': 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0',
			'cbc:ProfileID': 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
			'cbc:ID': invoice.number,
			'cbc:IssueDate': invoice.issueDate,
			'cbc:DueDate': invoice.dueDate,
			'cbc:InvoiceTypeCode': '380',
			...invoice.note ? { 'cbc:Note': invoice.note } : {},
			'cbc:DocumentCurrencyCode': 'EUR',
			'cbc:BuyerReference': invoice.buyerReference,
			...invoice.periodStartDate && invoice.periodEndDate
				? {
					'cac:InvoicePeriod': {
						'cbc:StartDate': invoice.periodStartDate,
						'cbc:EndDate': invoice.periodEndDate,
					},
				}
				: {},
			...invoice.orderReference ? { 'cac:OrderReference': { 'cbc:ID': invoice.orderReference } } : {},
			'cac:AccountingSupplierParty': {
				'cac:Party': party({
					endpointScheme: seller.electronicAddressScheme,
					endpoint: seller.electronicAddress,
					identifier: seller.identifier,
					tradingName: seller.tradingName,
					street: seller.street,
					city: seller.city,
					postcode: seller.postcode,
					country: seller.country,
					// Not on an invoice that is not subject to VAT (BR-O-2).
					vatId: notSubject ? null : seller.vatId,
					taxNumber: seller.taxNumber,
					registrationName: seller.name,
					legalForm: seller.legalForm,
					contact: {
						name: seller.contactName,
						phone: seller.contactPhone,
						email: seller.contactEmail,
					},
				}),
			},
			'cac:AccountingCustomerParty': {
				'cac:Party': party({
					endpointScheme: invoice.buyerElectronicAddressScheme,
					endpoint: invoice.buyerElectronicAddress,
					street: invoice.buyerStreet,
					city: invoice.buyerCity,
					postcode: invoice.buyerPostcode,
					country: invoice.buyerCountry,
					vatId: notSubject ? null : invoice.buyerVatId,
					registrationName: invoice.buyerName,
				}),
			},
			...invoice.deliveryDate
				? { 'cac:Delivery': { 'cbc:ActualDeliveryDate': invoice.deliveryDate } }
				: {},
			'cac:PaymentMeans': {
				// SEPA credit transfer
				'cbc:PaymentMeansCode': '58',
				'cbc:PaymentID': invoice.number,
				'cac:PayeeFinancialAccount': {
					'cbc:ID': invoice.payeeIban,
					'cbc:Name': invoice.payeeName,
				},
			},
			'cac:PaymentTerms': {
				'cbc:Note': invoice.paymentTerms ??
					`Zahlbar ohne Abzug bis zum ${formatDate(invoice.dueDate, 'compact')}.`,
			},
			'cac:TaxTotal': {
				'cbc:TaxAmount': amount(totals.vatAmount),
				'cac:TaxSubtotal': totals.breakdown.map((group) => ({
					'cbc:TaxableAmount': amount(group.taxableAmount),
					'cbc:TaxAmount': amount(group.taxAmount),
					'cac:TaxCategory': {
						'cbc:ID': group.category,
						// XRechnung requires the rate in the breakdown (BR-DE-14), so
						// even a group that is not subject to VAT carries zero.
						'cbc:Percent': rate(group.rate),
						...exemption(group.category),
						'cac:TaxScheme': { 'cbc:ID': 'VAT' },
					},
				})),
			},
			'cac:LegalMonetaryTotal': {
				'cbc:LineExtensionAmount': amount(totals.netAmount),
				'cbc:TaxExclusiveAmount': amount(totals.netAmount),
				'cbc:TaxInclusiveAmount': amount(totals.totalAmount),
				'cbc:PayableAmount': amount(totals.totalAmount),
			},
			'cac:InvoiceLine': lines.map((line) => ({
				'cbc:ID': String(line.ord),
				'cbc:InvoicedQuantity': { '#text': String(line.quantity), '@_unitCode': line.unitCode },
				'cbc:LineExtensionAmount': amount(invoiceLineNetAmount(line)),
				'cac:Item': {
					...line.description ? { 'cbc:Description': line.description } : {},
					'cbc:Name': line.name,
					'cac:ClassifiedTaxCategory': {
						'cbc:ID': line.vatCategory,
						// A line that is not subject to VAT has no rate (BR-O-5).
						...line.vatCategory === 'O'
							? {}
							: { 'cbc:Percent': rate(line.vatRate) },
						'cac:TaxScheme': { 'cbc:ID': 'VAT' },
					},
				},
				'cac:Price': {
					'cbc:PriceAmount': amount(line.unitPrice),
				},
			})),
		},
	}

	const builder = new XMLBuilder({
		ignoreAttributes: false,
		attributeNamePrefix: '@_',
		format: true,
		indentBy: '\t',
		suppressBooleanAttributes: false,
	})
	return builder.build(document)
}
