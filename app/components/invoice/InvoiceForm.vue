<script setup lang="ts">
import type { InvoiceFormModel } from '~/types'

defineOptions({
	summaryItems: 4,
})

const props = defineProps<{
	selectedItem: string | null
	readonly?: boolean
	summaryOffset?: number
	meta?: unknown
	presets?: unknown
	/** The unit that issues the invoice, the initiator of the process. */
	organizationItem?: string | null
}>()

const presets = useProcessPresets(() => props.presets, () => props.readonly)

const emit = defineEmits<{
	select: [item: string]
}>()

const model = defineModel<InvoiceFormModel>({
	required: true,
})

const { t } = useI18n()

// The view of a process only shows what was submitted, it needs nothing from
// the issuer.
const { data: issuer } = useFetch('/api/invoiceIssuer', {
	query: computed(() => ({ organizationItem: props.organizationItem ?? undefined })),
	immediate: !props.readonly && !!props.organizationItem,
	watch: false,
})

const categories = computed(() => new Set(model.value.lines.map((line) => line.vatCategory)))
const notSubject = computed(() => categories.value.has('O'))
const exempt = computed(() => categories.value.has('E') || notSubject.value)

const sellerViolations = computed(() => issuer.value
	? invoiceSellerViolations({ ...issuer.value.seller }, categories.value)
	: [])
const lineViolations = computed(() => model.value.lines.length > 0
	? invoiceLineViolations(model.value)
	: [])

const schemeOptions = computed(() => invoiceElectronicAddressSchemes.map((scheme) => ({
	value: scheme,
	label: t(`invoice.electronicAddressScheme.${scheme}`),
})))

const scheme = computed({
	get: () => model.value.buyerElectronicAddressScheme,
	set: (value: string) => {
		model.value.buyerElectronicAddressScheme = value as InvoiceElectronicAddressScheme
	},
})

// An invoice that is not subject to VAT always carries the same code, the
// options of an exemption depend on the reason.
const exemptionCodeOptions = computed(() => notSubject.value
	? invoiceExemptionReasonCodes.O.map((code) => ({ value: code, label: code }))
	: [
		{ value: '', label: 'Kein Code' },
		...invoiceExemptionReasonCodes.E.map((code) => ({ value: code, label: code })),
	])

const exemptionCode = computed({
	get: () => notSubject.value ? invoiceExemptionReasonCodes.O[0] : model.value.vatExemptionReasonCode ?? '',
	set: (value: string) => {
		model.value.vatExemptionReasonCode = value || null
	},
})

const paymentTermDays = computed({
	get: () => model.value.paymentTermDays,
	set: (value: number | null) => {
		model.value.paymentTermDays = value ?? 0
	},
})

const totals = computed(() => calculateInvoiceTotals(model.value.lines))

const buyerElectronicAddress = computed(() => model.value.buyerElectronicAddress
	? `${model.value.buyerElectronicAddress} ` +
		`(${t(`invoice.electronicAddressScheme.${model.value.buyerElectronicAddressScheme}`)})`
	: '–')

const buyerAddress = computed(() => [
	model.value.buyerStreet,
	`${model.value.buyerPostcode} ${model.value.buyerCity}`.trim(),
	model.value.buyerCountry === 'DE' ? null : model.value.buyerCountry,
].filter(Boolean).join(', ') || '–')
</script>

<template lang="pug">
template(v-if="props.selectedItem === 'invoice-seller'")
	InvoiceBankAccountInput(
		v-if="presets.visible('bankAccount')"
		v-model="model.bankAccount"
		:accounts="issuer?.accounts ?? []"
		:readonly="presets.readonly('bankAccount')"
	)
	KernAlert(
		v-if="!props.readonly && issuer && issuer.accounts.length === 0"
		type="warning"
		:dismissible="false"
		title="Kein Bankkonto vorhanden"
		text="Weder die Organisationseinheit noch eine übergeordnete hat ein Bankkonto hinterlegt."
	)
	InvoiceSellerPreview(
		v-if="issuer"
		:seller="issuer.seller"
		:violations="sellerViolations"
	)
template(v-if="props.selectedItem === 'invoice-buyer'")
	InvoiceTextInput(
		v-if="presets.visible('buyerName')"
		v-model="model.buyerName"
		label="Name des Käufers"
		:max="256"
		:readonly="presets.readonly('buyerName')"
	)
	InvoiceTextInput(
		v-if="presets.visible('buyerStreet')"
		v-model="model.buyerStreet"
		label="Straße und Hausnummer"
		:max="256"
		:readonly="presets.readonly('buyerStreet')"
		optional
	)
	.kern-fieldset__body.kern-fieldset__body--horizontal
		InvoiceTextInput.flex-1(
			v-if="presets.visible('buyerPostcode')"
			v-model="model.buyerPostcode"
			label="Postleitzahl"
			:max="16"
			:readonly="presets.readonly('buyerPostcode')"
		)
		InvoiceTextInput.flex-1(
			v-if="presets.visible('buyerCity')"
			v-model="model.buyerCity"
			label="Ort"
			:max="256"
			:readonly="presets.readonly('buyerCity')"
		)
		InvoiceTextInput.flex-1(
			v-if="presets.visible('buyerCountry')"
			v-model="model.buyerCountry"
			label="Ländercode"
			hint="Zweistellig, etwa DE."
			:max="2"
			:readonly="presets.readonly('buyerCountry')"
		)
	InvoiceTextInput(
		v-if="presets.visible('buyerReference')"
		v-model="model.buyerReference"
		label="Käuferreferenz"
		hint="Bei öffentlichen Auftraggebern die Leitweg-ID, sonst die vom Käufer genannte Referenz."
		:max="256"
		:readonly="presets.readonly('buyerReference')"
	)
	.kern-fieldset__body.kern-fieldset__body--horizontal(
		v-if="presets.visible('buyerElectronicAddress')"
	)
		InvoiceSelect.flex-1(
			v-model="scheme"
			label="Art der elektronischen Adresse"
			:options="schemeOptions"
			:readonly="presets.readonly('buyerElectronicAddress')"
		)
		InvoiceTextInput.flex-1(
			v-model="model.buyerElectronicAddress"
			label="Elektronische Adresse des Käufers"
			hint="Adresse, an die die Rechnung zugestellt wird."
			:max="256"
			:readonly="presets.readonly('buyerElectronicAddress')"
		)
	InvoiceTextInput(
		v-if="!notSubject && presets.visible('buyerVatId')"
		v-model="model.buyerVatId"
		label="USt-IdNr. des Käufers"
		:max="32"
		:readonly="presets.readonly('buyerVatId')"
		optional
	)
template(v-if="props.selectedItem === 'invoice-details'")
	InvoiceTextInput(
		v-if="presets.visible('title')"
		v-model="model.title"
		label="Bezeichnung"
		hint="Interne Bezeichnung für Listen und den Prozess."
		:max="256"
		:readonly="presets.readonly('title')"
	)
	InvoiceTextInput(
		v-if="presets.visible('note')"
		v-model="model.note"
		label="Bemerkung auf der Rechnung"
		:max="1024"
		:readonly="presets.readonly('note')"
		optional
	)
	InvoiceTextInput(
		v-if="presets.visible('orderReference')"
		v-model="model.orderReference"
		label="Bestellnummer des Käufers"
		:max="256"
		:readonly="presets.readonly('orderReference')"
		optional
	)
	p.kern-body Geben Sie entweder das Leistungsdatum oder den Leistungszeitraum an.
	InvoiceDateInput(
		v-if="presets.visible('deliveryDate')"
		v-model="model.deliveryDate"
		label="Leistungsdatum"
		:readonly="presets.readonly('deliveryDate')"
	)
	.kern-fieldset__body.kern-fieldset__body--horizontal(
		v-if="presets.visible('periodStartDate', 'periodEndDate')"
	)
		InvoiceDateInput.flex-1(
			v-model="model.periodStartDate"
			label="Leistungszeitraum von"
			:readonly="presets.readonly('periodStartDate')"
		)
		InvoiceDateInput.flex-1(
			v-model="model.periodEndDate"
			label="Leistungszeitraum bis"
			:readonly="presets.readonly('periodEndDate')"
		)
	InvoiceNumberInput(
		v-if="presets.visible('paymentTermDays')"
		v-model="paymentTermDays"
		label="Zahlungsziel in Tagen"
		hint="Das Fälligkeitsdatum wird ab dem Tag der Ausstellung berechnet."
		:min="0"
		:readonly="presets.readonly('paymentTermDays')"
	)
	InvoiceTextInput(
		v-if="presets.visible('paymentTerms')"
		v-model="model.paymentTerms"
		label="Zahlungsbedingungen"
		hint="Ohne Angabe: „Zahlbar ohne Abzug bis zum …“"
		:max="1024"
		:readonly="presets.readonly('paymentTerms')"
		optional
	)
template(v-if="props.selectedItem === 'invoice-lines'")
	KernAlert(
		v-if="lineViolations.length > 0"
		type="warning"
		:dismissible="false"
		title="Die Positionen sind noch nicht vollständig"
		:items="lineViolations"
	)
	InvoiceLinesInput(
		v-model="model.lines"
		:readonly="presets.readonly('lines')"
	)
	template(v-if="exempt")
		InvoiceSelect(
			v-model="exemptionCode"
			label="Code des Befreiungsgrundes"
			:options="exemptionCodeOptions"
			:readonly="presets.readonly('vatExemptionReasonCode')"
		)
		InvoiceTextInput(
			v-model="model.vatExemptionReason"
			:label="notSubject ? 'Grund der Nichtsteuerbarkeit' : 'Grund der Steuerbefreiung'"
			hint="Erscheint auf der Rechnung, etwa „Nicht steuerbar nach § 2b UStG“ oder „Steuerfrei nach § 4 Nr. 22 UStG“."
			:max="1024"
			:readonly="presets.readonly('vatExemptionReason')"
		)
	InvoiceTotals(:lines="model.lines")
template(v-if="props.selectedItem === 'summary'")
	KernSummary(
		:number="(props.summaryOffset ?? 0) + 1"
		title="Rechnungssteller"
		:items=`[
			{
				key: 'Bankkonto',
				value: model.bankAccount
					? model.bankAccount.name + ' (' + formatIban(model.bankAccount.iban) + ')'
					: '–',
			},
		]`
		:readonly="props.readonly"
		@click.prevent="emit('select', 'invoice-seller')"
	)
	KernSummary(
		:number="(props.summaryOffset ?? 0) + 2"
		title="Käufer"
		:items=`[
			{ key: 'Name', value: model.buyerName || '–' },
			{ key: 'Anschrift', value: buyerAddress },
			{ key: 'Käuferreferenz', value: model.buyerReference || '–' },
			{
				key: 'Elektronische Adresse',
				value: buyerElectronicAddress,
			},
			...(model.buyerVatId && !notSubject ? [{ key: 'USt-IdNr.', value: model.buyerVatId }] : []),
		]`
		:readonly="props.readonly"
		@click.prevent="emit('select', 'invoice-buyer')"
	)
	KernSummary(
		:number="(props.summaryOffset ?? 0) + 3"
		title="Angaben zur Rechnung"
		:items=`[
			{ key: 'Bezeichnung', value: model.title || '–' },
			{ key: 'Leistung', value: formatInvoiceServiceDate(model) || '–' },
			{ key: 'Zahlungsziel', value: model.paymentTermDays + ' Tage' },
			...(model.orderReference ? [{ key: 'Bestellnummer', value: model.orderReference }] : []),
			...(model.note ? [{ key: 'Bemerkung', value: model.note }] : []),
		]`
		:readonly="props.readonly"
		@click.prevent="emit('select', 'invoice-details')"
	)
	KernSummary(
		:number="(props.summaryOffset ?? 0) + 4"
		title="Positionen"
		:items=`[
			...model.lines.map((line) => ({
				key: line.ord + ' ' + line.name,
				value: formatCurrency(invoiceLineNetAmount(line), 'amount') + ' netto, ' +
					formatInvoiceVat(line.vatCategory, line.vatRate),
			})),
			{ key: 'Summe netto', value: formatCurrency(totals.netAmount, 'amount') },
			{ key: 'Umsatzsteuer', value: formatCurrency(totals.vatAmount, 'amount') },
			{ key: 'Rechnungsbetrag', value: formatCurrency(totals.totalAmount, 'amount') },
			...(exempt ? [{ key: 'Befreiungsgrund', value: model.vatExemptionReason || '–' }] : []),
		]`
		:readonly="props.readonly"
		@click.prevent="emit('select', 'invoice-lines')"
	)
</template>
