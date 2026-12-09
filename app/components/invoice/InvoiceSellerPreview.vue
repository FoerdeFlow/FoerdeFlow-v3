<script setup lang="ts">
import type { InvoiceIssuer } from '~/types'

const props = defineProps<{
	seller: InvoiceIssuer['seller']
	violations: string[]
}>()

const items = computed(() => [
	{ key: 'Name', value: [ props.seller.name, props.seller.legalForm ].filter(Boolean).join(', ') || '–' },
	{
		key: 'Anschrift',
		value: [ props.seller.street, `${props.seller.postcode} ${props.seller.city}`.trim() ]
			.filter(Boolean).join(', ') || '–',
	},
	{ key: 'USt-IdNr.', value: props.seller.vatId || '–' },
	{ key: 'Steuernummer', value: props.seller.taxNumber || '–' },
	{ key: 'Elektronische Adresse', value: props.seller.electronicAddress || '–' },
	{
		key: 'Rechnungskontakt',
		value: [ props.seller.contactName, props.seller.contactPhone, props.seller.contactEmail ]
			.filter(Boolean).join(', ') || '–',
	},
])
</script>

<template lang="pug">
KernAlert(
	v-if="props.violations.length > 0"
	type="danger"
	:dismissible="false"
	title="Angaben zum Rechnungssteller unvollständig"
	text="Die Rechnung kann erst gestellt werden, wenn die Einstellungen ergänzt sind:"
	:items="props.violations"
)
h3.kern-heading-small Rechnungssteller laut Einstellungen
dl.kern-description-list
	.kern-description-list-item(
		v-for="item in items"
		:key="item.key"
	)
		dt.kern-description-list-item__key {{ item.key }}
		dd.kern-description-list-item__value {{ item.value }}
</template>
