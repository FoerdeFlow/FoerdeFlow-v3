<script setup lang="ts">
// An invoice consists of many plain text fields, so label, hint and limit are
// passed in instead of keeping a component per field.
const id = useId()

const props = defineProps<{
	label: string
	hint?: string
	/** The number of characters the column accepts at most. */
	max: number
	readonly?: boolean
	optional?: boolean
}>()

const model = defineModel<string | null>({
	required: true,
})

// Optional fields are stored as `null` while they are empty.
const text = computed({
	get: () => model.value ?? '',
	set: (value: string) => {
		model.value = props.optional && value === '' ? null : value
	},
})
</script>

<template lang="pug">
.kern-form-input
	label.kern-label(
		:for="id"
	)
		| {{ props.label }}
		template(v-if="props.optional")
			|
			| #[span.kern-label__optional - Optional]
	div.kern-hint(
		v-if="props.hint"
		:id="`${id}-hint`"
	) {{ props.hint }}
	input.kern-form-input__input(
		:id="id"
		v-model="text"
		type="text"
		:maxlength="props.max"
		:readonly="props.readonly"
		:aria-describedby="props.hint ? `${id}-hint` : undefined"
	)
	KernCharacterCount(
		v-if="!props.readonly"
		:value="text"
		:max="props.max"
	)
</template>
