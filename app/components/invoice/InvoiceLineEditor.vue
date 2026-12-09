<script setup lang="ts">
import type { InvoiceLineInput } from '~/types'

import { KernDialog } from '#components'

type Model = Omit<InvoiceLineInput, 'id' | 'ord'> & { ord: number | null }

const dialog = useTemplateRef<typeof KernDialog>('dialog')

const props = defineProps<{
	/** The ordinals of the other lines, not to be repeated. */
	usedOrds?: number[]
}>()

const { t } = useI18n()

const lineId = ref<string | symbol | null>(null)
const lineModel = ref<Model | null>(null)
const model = ref<Model | null>(null)
const modified = computed(() => {
	if(!lineModel.value || !model.value) return false
	return JSON.stringify(lineModel.value) !== JSON.stringify(model.value)
})

const ordConflict = computed(() => model.value?.ord !== null && model.value?.ord !== undefined &&
	props.usedOrds?.includes(model.value.ord)
	? 'Diese Positionsnummer ist bereits vergeben.'
	: null)

const valid = computed(() => {
	if(!model.value) return false
	return typeof model.value.ord === 'number' && Number.isInteger(model.value.ord) &&
		model.value.ord >= 1 && !ordConflict.value &&
		model.value.name.trim() !== '' &&
		model.value.quantity > 0 &&
		model.value.unitPrice >= 0
})

const unitOptions = computed(() => invoiceUnitCodes.map((code) => ({
	value: code,
	label: t(`invoice.unit.${code}`),
})))
const categoryOptions = computed(() => invoiceVatCategories.map((category) => ({
	value: category,
	label: t(`invoice.vatCategory.${category}`),
})))
const rateOptions = invoiceStandardVatRates.map((rate) => ({ value: String(rate), label: `${rate} %` }))

// The selects work with strings, the model keeps the category and rate typed.
const category = computed({
	get: () => model.value?.vatCategory ?? 'S',
	set: (value: string) => {
		if(!model.value) return
		model.value.vatCategory = value as InvoiceVatCategory
		model.value.vatRate = value === 'S' ? model.value.vatRate ?? invoiceStandardVatRates[0] : null
	},
})
const rate = computed({
	get: () => String(model.value?.vatRate ?? invoiceStandardVatRates[0]),
	set: (value: string) => {
		if(model.value) model.value.vatRate = Number(value)
	},
})
const unit = computed({
	get: () => model.value?.unitCode ?? 'C62',
	set: (value: string) => {
		if(model.value) model.value.unitCode = value as InvoiceUnitCode
	},
})
const unitPrice = computed({
	get: () => model.value?.unitPrice ?? null,
	set: (value: number | null) => {
		if(model.value) model.value.unitPrice = value ?? 0
	},
})
const quantity = computed({
	get: () => model.value?.quantity ?? null,
	set: (value: number | null) => {
		if(model.value) model.value.quantity = value ?? 0
	},
})
const net = computed(() => model.value ? invoiceLineNetAmount(model.value) : 0)

function openDialog(id: string | symbol | null, data: Model) {
	if(!dialog.value) return
	lineId.value = id
	lineModel.value = JSON.parse(JSON.stringify(data))
	model.value = JSON.parse(JSON.stringify(data))
	dialog.value.show()
}

defineExpose({
	create(ord: number, vatCategory: InvoiceVatCategory) {
		openDialog(null, {
			ord,
			name: '',
			description: null,
			quantity: 1,
			unitCode: 'C62',
			unitPrice: 0,
			vatCategory,
			vatRate: vatCategory === 'S' ? invoiceStandardVatRates[0] : null,
		})
	},
	edit({ id, ...line }: InvoiceLineInput) {
		openDialog(id, line)
	},
})

const emit = defineEmits<{
	save: [string | symbol | null, Omit<InvoiceLineInput, 'id'>]
}>()

function cancel() {
	dialog.value?.hide()
}

function save() {
	const line = model.value
	const ord = line?.ord ?? null
	if(!dialog.value || !line || ord === null) return
	dialog.value.hide()
	emit('save', lineId.value, { ...line, ord })
}
</script>

<template lang="pug">
KernDialog(
	ref="dialog"
	:title="lineId ? 'Position bearbeiten' : 'Position hinzufügen'"
	:modal="modified"
	:valid="valid"
	@cancel="cancel"
	@save="save"
)
	template(v-if="model")
		InvoiceNumberInput(
			v-model="model.ord"
			label="Positionsnummer"
			:min="1"
			:conflict="ordConflict"
		)
		InvoiceTextInput(
			v-model="model.name"
			label="Bezeichnung"
			:max="256"
		)
		InvoiceTextInput(
			v-model="model.description"
			label="Beschreibung"
			:max="1024"
			optional
		)
		.kern-fieldset__body.kern-fieldset__body--horizontal
			InvoiceNumberInput.flex-1(
				v-model="quantity"
				label="Menge"
				:decimals="3"
			)
			InvoiceSelect.flex-1(
				v-model="unit"
				label="Einheit"
				:options="unitOptions"
			)
			KernCurrencyInput.flex-1(
				v-model="unitPrice"
				label="Einzelpreis (netto)"
			)
		.kern-fieldset__body.kern-fieldset__body--horizontal
			InvoiceSelect.flex-1(
				v-model="category"
				label="Umsatzsteuer"
				:options="categoryOptions"
			)
			InvoiceSelect.flex-1(
				v-if="model.vatCategory === 'S'"
				v-model="rate"
				label="Steuersatz"
				:options="rateOptions"
			)
		p.kern-body Nettobetrag der Position: {{ formatCurrency(net, 'amount') }}
</template>
