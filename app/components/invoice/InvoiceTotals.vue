<script setup lang="ts">
import type { InvoiceLineInput } from '~/types'

const props = defineProps<{
	lines: InvoiceLineInput[]
}>()

const totals = computed(() => calculateInvoiceTotals(props.lines))
</script>

<template lang="pug">
dl.kern-description-list.mt-4
	.kern-description-list-item
		dt.kern-description-list-item__key Summe netto
		dd.kern-description-list-item__value {{ formatCurrency(totals.netAmount, 'amount') }}
	.kern-description-list-item(
		v-for="group in totals.breakdown"
		:key="`${group.category}:${group.rate}`"
	)
		dt.kern-description-list-item__key
			| Umsatzsteuer {{ formatInvoiceVat(group.category, group.rate) }}
			| auf {{ formatCurrency(group.taxableAmount, 'amount') }}
		dd.kern-description-list-item__value {{ formatCurrency(group.taxAmount, 'amount') }}
	.kern-description-list-item
		dt.kern-description-list-item__key
			strong Rechnungsbetrag
		dd.kern-description-list-item__value
			strong {{ formatCurrency(totals.totalAmount, 'amount') }}
</template>
