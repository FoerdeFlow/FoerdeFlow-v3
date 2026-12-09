<script setup lang="ts">
const id = useId()

const props = defineProps<{
	label: string
	hint?: string
	/** The number of decimal places that are accepted. */
	decimals?: number
	min?: number
	/** A message for a value that is taken already, e.g. a duplicate ordinal. */
	conflict?: string | null
	readonly?: boolean
}>()

const model = defineModel<number | null>({
	required: true,
})

/** Reads a number in the German notation, with a comma as decimal separator. */
function parse(value: string) {
	const text = value.trim().replaceAll('.', '').replace(',', '.')
	if(text === '' || !/^\d+(?:\.\d+)?$/.test(text)) return null
	return Number(text)
}

const format = (value: number | null) => value === null
	? ''
	: value.toLocaleString('de-DE', { maximumFractionDigits: props.decimals ?? 0, useGrouping: false })

const text = ref(format(model.value))
const editing = ref(false)

// Values coming from the outside are reformatted, but never while the field is
// being edited, so that the input does not change under the cursor.
watch(model, (value) => {
	if(editing.value) return
	text.value = format(value)
})

const error = computed(() => {
	if(editing.value) return null
	const value = parse(text.value)
	if(value === null) return 'Bitte geben Sie eine Zahl ein.'
	const factor = 10 ** (props.decimals ?? 0)
	if(Math.round(value * factor) !== value * factor) {
		return props.decimals
			? `Höchstens ${props.decimals} Nachkommastellen sind möglich.`
			: 'Bitte geben Sie eine ganze Zahl ein.'
	}
	if(props.min !== undefined && value < props.min) return `Der Wert muss mindestens ${props.min} betragen.`
	return props.conflict ?? null
})

const describedBy = computed(() => [
	props.hint ? `${id}-hint` : null,
	error.value ? `${id}-error` : null,
].filter((value) => value !== null).join(' ') || undefined)

function onInput() {
	model.value = parse(text.value)
}
</script>

<template lang="pug">
.kern-form-input(
	:class="{ 'kern-form-input--error': error }"
)
	label.kern-label(:for="id") {{ props.label }}
	.kern-hint(
		v-if="props.hint"
		:id="`${id}-hint`"
	) {{ props.hint }}
	input.kern-form-input__input(
		:id="id"
		v-model="text"
		type="text"
		inputmode="decimal"
		:readonly="props.readonly"
		:class="{ 'kern-form-input__input--error': error }"
		:aria-describedby="describedBy"
		@input="onInput"
		@focus="editing = true"
		@blur="editing = false; text = format(model)"
	)
	p.kern-error(
		v-if="error"
		:id="`${id}-error`"
		role="alert"
	)
		span.kern-icon.kern-icon--danger(aria-hidden="true")
		span.kern-body {{ error }}
</template>
