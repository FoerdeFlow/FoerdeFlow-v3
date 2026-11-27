<script setup lang="ts">
import { FetchError } from 'ofetch'

import { CalendarTokenEditor } from '#components'

const confirmDialogStore = useConfirmDialogStore()
const alertStore = useAlertStore()
const { t } = useI18n()

const { data, refresh } = useFetch('/api/calendarTokens', {
	default: () => [],
})

const editor = useTemplateRef<typeof CalendarTokenEditor>('editor')

// Der Abo-Link muss absolut sein, damit er sich in ein Kalenderprogramm
// einfügen lässt. Die Endung wählt das Format: `.ics` für Kalenderprogramme,
// `.json` für eigene Auswertungen desselben Feeds.
const formats = [ 'ics', 'json' ] as const
type Format = typeof formats[number]

const requestUrl = useRequestURL()
function subscriptionUrl(token: string, format: Format) {
	return `${requestUrl.origin}/api/calendar/${token}.${format}`
}

// Merkt sich, welcher Link zuletzt kopiert wurde, als `token.format`.
const copied = ref<string | null>(null)

function isCopied(token: string, format: Format) {
	return copied.value === `${token}.${format}`
}

function copyLabel(token: string, format: Format) {
	return isCopied(token, format)
		? t('calendarToken.copy.done')
		: t('calendarToken.copy.action', { format: format.toUpperCase() })
}

// Eine leere Auswahl schränkt nicht ein und wird deshalb als „alle“ gezeigt,
// nicht als leeres Feld.
function describeKinds(kinds: { eventType: { code: string, name: string } | null }[]) {
	if(kinds.length === 0) return t('calendarToken.all')
	return kinds
		.map((kind) => kind.eventType ? formatEventType(kind.eventType) : t('calendarToken.kind.session'))
		.join(', ')
}

function describeOrganizationItems(items: { organizationItem: { code: string, name: string } }[]) {
	if(items.length === 0) return t('calendarToken.all')
	return items.map((item) => formatOrganizationItem(item.organizationItem)).join(', ')
}

async function copy(token: string, format: Format) {
	try {
		await navigator.clipboard.writeText(subscriptionUrl(token, format))
		copied.value = `${token}.${format}`
	} catch(_) {
		alertStore.showAlert({
			type: 'danger',
			title: t('calendarToken.copy.action', { format: format.toUpperCase() }),
			text: t('calendarToken.copy.error'),
		})
	}
}

function create() {
	if(!editor.value) return
	editor.value.create()
}

function edit({ id }: { id: string }) {
	if(!editor.value) return
	editor.value.edit(id)
}

async function remove({ id }: { id: string }) {
	if(await confirmDialogStore.askConfirm({
		title: t('calendarToken.remove.title'),
		text: t('calendarToken.remove.text'),
	})) {
		try {
			await $fetch(`/api/calendarTokens/${id}`, { method: 'DELETE' })
			await refresh()
		} catch(e: unknown) {
			if(e instanceof FetchError) {
				alertStore.showAlert({
					type: 'danger',
					title: t('calendarToken.remove.error.title'),
					text: e.data?.message ?? t('calendarToken.remove.error.message'),
				})
			}
		}
	}
}
</script>

<template lang="pug">
h1.kern-heading-large {{ $t('calendarToken.title') }}
p.kern-body.mb-8 {{ $t('calendarToken.intro') }}
KernTable(
	:caption="$t('calendarToken.table.caption')"
	create-permission="calendarTokens.create"
	update-permission="calendarTokens.update"
	delete-permission="calendarTokens.delete"
	show-actions
	:columns="[ 'name', 'url', 'lastAccessedAt' ]"
	:data="data"
	@create="create"
	@edit="edit"
	@remove="remove"
)
	template(#name-header)
		| {{ $t('calendarToken.field.name') }}
	template(#name-body="{ item }")
		| {{ item.name }}
		dl.ff3-filters
			dt {{ $t('calendarToken.field.kinds') }}
			dd {{ describeKinds(item.kinds) }}
			dt {{ $t('calendarToken.field.organizationItems') }}
			dd {{ describeOrganizationItems(item.organizationItems) }}
	template(#url-header)
		| {{ $t('calendarToken.field.url') }}
	template(#url-body="{ item }")
		ul.ff3-links
			li(
				v-for="format in formats"
				:key="format"
			)
				span.ff3-format {{ format.toUpperCase() }}
				code.ff3-token {{ subscriptionUrl(item.token, format) }}
				button.kern-btn.kern-btn--x-small.kern-btn--tertiary(
					@click="copy(item.token, format)"
				)
					span.kern-icon(
						aria-hidden="true"
						:class="isCopied(item.token, format) ? 'kern-icon--check' : 'kern-icon--content-copy'"
					)
					span.kern-label.kern-sr-only {{ copyLabel(item.token, format) }}
	template(#lastAccessedAt-header)
		| {{ $t('calendarToken.field.lastAccessedAt') }}
	template(#lastAccessedAt-body="{ item }")
		| {{ item.lastAccessedAt ? formatDatetime(item.lastAccessedAt, 'compact') : $t('calendarToken.never') }}
CalendarTokenEditor(
	ref="editor"
	@refresh="refresh"
)
</template>

<style scoped>
/* Je Format eine Zeile: Kürzel, Link, Kopierknopf. */
.ff3-links {
	display: grid;
	grid-template-columns: auto 1fr auto;
	align-items: center;
	gap: var(--kern-metric-space-x-small, 0.25rem) var(--kern-metric-space-small, 0.5rem);
	margin: 0;
	padding: 0;
	list-style: none;
}

.ff3-links li {
	display: contents;
}

.ff3-format {
	font-size: 0.875em;
	font-weight: 600;
}

/* Der Link ist lang und darf die Tabelle nicht auseinanderziehen. */
.ff3-token {
	overflow-wrap: anywhere;
	font-size: 0.875em;
}

/* Die Filter stehen als Beiwerk unter dem Namen. */
.ff3-filters {
	display: grid;
	grid-template-columns: auto 1fr;
	gap: 0 var(--kern-metric-space-small, 0.5rem);
	margin-top: var(--kern-metric-space-small, 0.5rem);
	font-size: 0.875em;
}

.ff3-filters dt::after {
	content: ":";
}
</style>
