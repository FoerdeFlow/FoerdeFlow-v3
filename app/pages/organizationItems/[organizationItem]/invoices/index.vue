<script setup lang="ts">
const route = useRoute('organizationItems-organizationItem-invoices')

const { data: organizationItemData } = useFetch(
	() => `/api/organizationItems/${route.params.organizationItem}`,
	{
		default: () => ({
			code: '',
			name: '',
		}),
	},
)

const { data } = useFetch('/api/invoices', {
	query: {
		organizationItem: route.params.organizationItem,
	},
	default: () => [],
})

const scope = computed(() => ({
	organizationItem: route.params.organizationItem,
}))

function openPdf({ id }: { id: string }) {
	window.open(`/api/invoices/${id}/pdf`, '_blank')
}

function downloadXml({ id }: { id: string }) {
	window.open(`/api/invoices/${id}/xml`, '_blank')
}
</script>

<template lang="pug">
aside
	NuxtLink.kern-link(
		:to=`{
			name: 'organizationItems-organizationItem',
			params: { organizationItem: route.params.organizationItem },
		}`
	)
		span.kern-icon.kern-icon--arrow-back(aria-hidden="true")
		| Zurück zur Organisationseinheit
header
	p.kern-preline {{ organizationItemData.name }} ({{ organizationItemData.code }})
	h1.kern-heading-large {{ $t('invoice.title') }}
.mb-8
	KernText(:text="$t('invoice.menu.description')")
	p.kern-body
		| Rechnungen werden über einen Prozess gestellt und nach dessen Abschluss hier
		| mit Nummer und Datum aufgeführt.
KernTable(
	:caption="$t('invoice.table.caption')"
	:create-permission="null"
	:update-permission="null"
	:delete-permission="null"
	:columns=`[
		{ name: 'number', width: '10em' },
		{ name: 'issueDate', width: '9em' },
		'buyer',
		{ name: 'totalAmount', width: '10em', class: 'numeric' },
		{ name: 'dueDate', width: '9em' },
	]`
	:data="data ?? []"
	:scope="scope"
	show-actions
)
	template(#number-header) {{ $t('invoice.field.number') }}
	template(#number-body="{ item }") {{ item.number }}
	template(#issueDate-header) {{ $t('invoice.field.issueDate') }}
	template(#issueDate-body="{ item }") {{ formatDate(item.issueDate, 'compact') }}
	template(#buyer-header) {{ $t('invoice.field.buyer') }}
	template(#buyer-body="{ item }")
		| {{ item.buyerName }}
		br
		span.kern-body.kern-body--small {{ item.title }}
	template(#totalAmount-header) {{ $t('invoice.field.totalAmount') }}
	template(#totalAmount-body="{ item }") {{ formatCurrency(item.totalAmount, 'amount') }}
	template(#dueDate-header) {{ $t('invoice.field.dueDate') }}
	template(#dueDate-body="{ item }") {{ formatDate(item.dueDate, 'compact') }}
	template(#actions="{ item }")
		button.kern-btn.kern-btn--tertiary(
			@click="openPdf(item)"
		)
			span.kern-icon.kern-icon--visibility(aria-hidden="true")
			span.kern-label.kern-sr-only {{ $t('invoice.download.pdf') }}
		button.kern-btn.kern-btn--tertiary(
			@click="downloadXml(item)"
		)
			span.kern-icon.kern-icon--download(aria-hidden="true")
			span.kern-label.kern-sr-only {{ $t('invoice.download.xml') }}
</template>
