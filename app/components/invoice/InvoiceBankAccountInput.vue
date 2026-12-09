<script setup lang="ts">
import type { InvoicePayeeAccount } from '~/types'

const id = useId()

const props = defineProps<{
	accounts: NonNullable<InvoicePayeeAccount>[]
	readonly?: boolean
}>()

const model = defineModel<InvoicePayeeAccount>({
	required: true,
})

const selected = computed({
	get: () => model.value?.id ?? '',
	set: (value: string) => {
		model.value = props.accounts.find((account) => account.id === value) ?? null
	},
})

function label(account: NonNullable<InvoicePayeeAccount>) {
	const owner = account.organizationItem ? ` – ${formatOrganizationItem(account.organizationItem)}` : ''
	return `${account.name} (${formatIban(account.iban)})${owner}`
}
</script>

<template lang="pug">
.kern-form-input
	label.kern-label(:for="id") Bankkonto für den Zahlungseingang
	div.kern-hint(:id="`${id}-hint`")
		| Konten der Organisationseinheit und der ihr übergeordneten Einheiten.
	template(v-if="props.readonly")
		input.kern-form-input__input(
			:id="id"
			:value="model ? label(model) : '–'"
			type="text"
			readonly
		)
	.kern-form-input__select-wrapper(v-else)
		select.kern-form-input__select(
			:id="id"
			v-model="selected"
			:aria-describedby="`${id}-hint`"
		)
			option(
value=""
disabled) Bitte auswählen
			option(
				v-for="account in props.accounts"
				:key="account.id"
				:value="account.id"
			) {{ label(account) }}
</template>
