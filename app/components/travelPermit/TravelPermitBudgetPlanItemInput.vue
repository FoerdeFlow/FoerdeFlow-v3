<script setup lang="ts">
import type { TravelPermitBudgetPlanItem } from '~/types'

const id = useId()

const props = defineProps<{
	role: string | null
	specialAllocation: string | null
	/** The first day of the journey, the plan in force then is offered. */
	startDate: string | null
	/** Whether titles of budget plans that are still being applied for may be picked. */
	pending?: boolean
	readonly?: boolean
}>()

const model = defineModel<TravelPermitBudgetPlanItem>({
	required: true,
})

const query = computed(() => ({
	role: props.role ?? undefined,
	specialAllocation: props.specialAllocation ?? undefined,
	startDate: props.startDate ?? undefined,
	pending: props.pending ? 'true' : undefined,
}))

const { data } = useFetch('/api/travelPermits/budgetPlanItems', {
	query,
	immediate: !!props.role && !!props.startDate,
	watch: [ query ],
	default: () => [],
})

const approvedItems = computed(() => data.value.filter((item) => !('pending' in item)))
/** The titles a supplement adds to the plan in force. */
const supplementItems = computed(() => data.value.filter((item) =>
	'pending' in item && !('pending' in item.plan)))
/** The titles of plans that are applied for as a whole. */
const applicationItems = computed(() => data.value.filter((item) =>
	'pending' in item && 'pending' in item.plan))
/** The plans applied for as a whole, each with its titles. */
const applications = computed(() => [ ...new Set(applicationItems.value.map((item) => item.plan.id)) ]
	.map((planId) => {
		const items = applicationItems.value.filter((item) => item.plan.id === planId)
		return { id: planId, plan: items[0]?.plan ?? null, items }
	}))

const plan = computed(() => approvedItems.value[0]?.plan ?? supplementItems.value[0]?.plan ??
	(model.value && !('pending' in model.value.plan) ? model.value.plan : null))

const selectModel = computed({
	get: () => model.value?.id ?? '',
	set: (v) => {
		model.value = data.value.find((item) => item.id === v) ?? null
	},
})
</script>

<template lang="pug">
.kern-form-input
	label.kern-label(:for="id") Haushaltstitel
	.kern-hint(
		v-if="plan"
		:id="`${id}-hint`"
	) {{ formatBudget(plan.budget) }}, Haushaltsperiode {{ formatBudgetPlan(plan) }}
	.kern-hint(
		v-else-if="!props.readonly && applications.length"
		:id="`${id}-hint`"
	)
		| Für den Haushalt der Rolle oder der Sonderzuweisung gilt zu Reisebeginn noch kein
		| Haushaltsplan, es kann aber ein Titel eines beantragten Plans gewählt werden.
	.kern-hint(
		v-else-if="!props.readonly"
		:id="`${id}-hint`"
	) Für den Haushalt der Rolle oder der Sonderzuweisung gilt zu Reisebeginn kein Haushaltsplan.
	.kern-form-input__select-wrapper
		select.kern-form-input__select(
			:id="id"
			v-model="selectModel"
			:disabled="props.readonly"
			:aria-describedby="`${id}-hint`"
		)
			option(value="") - Bitte wählen -
			option(
				v-if="model && !data.some((item) => item.id === model?.id)"
				:value="model.id"
			) {{ formatBudgetPlanItem(model) }}
			option(
				v-for="item of approvedItems"
				:key="item.id"
				:value="item.id"
			) {{ formatBudgetPlanItem(item) }}
			optgroup(
				v-if="supplementItems.length"
				label="Beantragte Haushaltstitel"
			)
				option(
					v-for="item of supplementItems"
					:key="item.id"
					:value="item.id"
				) {{ formatBudgetPlanItem(item) }}
			optgroup(
				v-for="application of applications"
				:key="application.id"
				:label="`Beantragter Haushaltsplan ${formatBudgetPlan(application.plan)}`"
			)
				option(
					v-for="item of application.items"
					:key="item.id"
					:value="item.id"
				) {{ formatBudgetPlanItem(item) }}
</template>
