<script setup lang="ts">
import type { InvoiceLineEditor } from '#components'
import type { InvoiceLineInput } from '~/types'

const editor = useTemplateRef<typeof InvoiceLineEditor>('editor')

const props = defineProps<{
	readonly?: boolean
}>()

const model = defineModel<InvoiceLineInput[]>({
	required: true,
})

const { t } = useI18n()

// Which line the editor is working on, so that its own ordinal does not count
// as taken. `undefined` means that a new line is being created.
const editing = ref<string | symbol | null | undefined>()

const usedOrds = computed(() => model.value
	.filter((line) => line.id !== editing.value)
	.map((line) => line.ord))

// Ordinals are handed out in steps of ten, so that lines can be squeezed in
// between them later on.
const nextOrd = computed(() => Math.floor(Math.max(0, ...usedOrds.value) / 10) * 10 + 10)

const sortedLines = computed(() => model.value.toSorted((a, b) => a.ord - b.ord))

function create() {
	if(!editor.value) return
	editing.value = undefined
	// A new line takes over the category of the others, which may not be mixed
	// with one that is not subject to VAT anyway.
	editor.value.create(nextOrd.value, model.value[0]?.vatCategory ?? 'S')
}

function edit(line: InvoiceLineInput) {
	if(!editor.value) return
	editing.value = line.id
	editor.value.edit(line)
}

function remove(line: InvoiceLineInput) {
	const index = model.value.findIndex((entry) => entry === line)
	if(index === -1) return
	model.value.splice(index, 1)
}

function save(id: string | symbol | null, line: Omit<InvoiceLineInput, 'id'>) {
	if(id) {
		const index = model.value.findIndex((entry) => entry.id === id)
		if(index === -1) return
		model.value[index] = { id, ...line }
	} else {
		model.value.push({ id: Symbol('newLine'), ...line })
	}
}

const quantityLabel = (line: InvoiceLineInput) =>
	`${formatNumber(line.quantity)} ${t(`invoice.unit.${line.unitCode}`)}`
</script>

<template lang="pug">
KernTable.w-full(
	caption="Positionen der Rechnung"
	:create-permission="props.readonly ? null : true"
	:update-permission="props.readonly ? null : true"
	:delete-permission="props.readonly ? null : true"
	:columns=`[
		{ name: 'name' },
		{ name: 'quantity', width: '10em', class: 'numeric' },
		{ name: 'unitPrice', width: '10em', class: 'numeric' },
		{ name: 'vat', width: '10em' },
		{ name: 'net', width: '10em', class: 'numeric' },
	]`
	:data="sortedLines"
	@create="create"
	@edit="edit"
	@remove="remove"
)
	template(#name-header) Bezeichnung
	template(#name-body="{ item }")
		span.kern-body--small ({{ item.ord }})
		| &nbsp;
		span.kern-body {{ item.name }}
		template(v-if="item.description")
			br
			span.kern-body.kern-body--small {{ item.description }}
	template(#quantity-header) Menge
	template(#quantity-body="{ item }") {{ quantityLabel(item) }}
	template(#unitPrice-header) Einzelpreis
	template(#unitPrice-body="{ item }") {{ formatCurrency(item.unitPrice, 'amount') }}
	template(#vat-header) USt
	template(#vat-body="{ item }") {{ formatInvoiceVat(item.vatCategory, item.vatRate) }}
	template(#net-header) Netto
	template(#net-body="{ item }") {{ formatCurrency(invoiceLineNetAmount(item), 'amount') }}
InvoiceLineEditor(
	ref="editor"
	:used-ords="usedOrds"
	@save="save"
)
</template>
