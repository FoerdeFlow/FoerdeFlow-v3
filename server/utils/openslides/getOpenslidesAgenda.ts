import type { OpenslidesClient } from 'openslides-client'

/** An item of the agenda of an OpenSlides meeting, with its sub-items. */
export interface OpenslidesAgendaItem {
	id: number
	/** The number OpenSlides shows for the item, e.g. `TOP 3` or `3.1` */
	number: string | null
	title: string
	level: number
	children: OpenslidesAgendaItem[]
}

/**
 * Loads the titles of the objects agenda items point to, grouped by their
 * collection.
 *
 * @param client - The connected OpenSlides client
 * @param contentObjectIds - The fully qualified ids, e.g. `topic/1`
 * @returns The titles by fully qualified id
 */
async function loadContentObjectTitles(client: OpenslidesClient, contentObjectIds: string[]) {
	const idsOf = (collection: string) => contentObjectIds
		.filter((fqid) => fqid.startsWith(`${collection}/`))
		.map((fqid) => Number(fqid.split('/')[1]))

	const topicIds = idsOf('topic')
	const motionIds = idsOf('motion')
	const assignmentIds = idsOf('assignment')
	const motionBlockIds = idsOf('motion_block')

	const [ topics, motions, assignments, motionBlocks ] = await Promise.all([
		topicIds.length
			? client.get({ collection: 'topic', ids: topicIds, fields: [ 'id', 'title' ] })
			: [],
		motionIds.length
			? client.get({ collection: 'motion', ids: motionIds, fields: [ 'id', 'title', 'number' ] })
			: [],
		assignmentIds.length
			? client.get({ collection: 'assignment', ids: assignmentIds, fields: [ 'id', 'title' ] })
			: [],
		motionBlockIds.length
			? client.get({ collection: 'motion_block', ids: motionBlockIds, fields: [ 'id', 'title' ] })
			: [],
	])

	return new Map<string, string>([
		...topics.map((topic) => [ `topic/${topic.id}`, topic.title ] as const),
		...motions.map((motion) => [
			`motion/${motion.id}`,
			motion.number ? `Antrag ${motion.number}: ${motion.title}` : `Antrag: ${motion.title}`,
		] as const),
		...assignments.map((assignment) => [
			`assignment/${assignment.id}`,
			`Wahl: ${assignment.title}`,
		] as const),
		...motionBlocks.map((motionBlock) => [
			`motion_block/${motionBlock.id}`,
			motionBlock.title,
		] as const),
	])
}

/**
 * Loads the agenda of an OpenSlides meeting as a tree in the order OpenSlides
 * shows it. Items hidden from the agenda are left out, internal ones are kept.
 *
 * @param client - The connected OpenSlides client
 * @param meetingId - The id of the meeting in OpenSlides
 * @returns The top-level agenda items
 */
export async function getOpenslidesAgenda(
	client: OpenslidesClient,
	meetingId: number,
): Promise<OpenslidesAgendaItem[]> {
	const [ meeting ] = await client.get({
		collection: 'meeting',
		ids: [ meetingId ],
		fields: [ 'agenda_item_ids' ],
	})

	const agendaItemIds = meeting?.agenda_item_ids ?? []
	if(!agendaItemIds.length) {
		return []
	}

	const agendaItems = (await client.get({
		collection: 'agenda_item',
		ids: agendaItemIds,
		fields: [ 'id', 'item_number', 'is_hidden', 'level', 'weight', 'content_object_id', 'parent_id' ],
	})).filter((item) => !item.is_hidden)

	const titles = await loadContentObjectTitles(client, agendaItems.map((item) => item.content_object_id))

	const buildLevel = (parentId: number | null): OpenslidesAgendaItem[] => agendaItems
		.filter((item) => (item.parent_id ?? null) === parentId)
		.sort((a, b) => a.weight - b.weight || a.id - b.id)
		.map((item) => ({
			id: item.id,
			// OpenSlides leaves the number empty rather than null when there is none.
			// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
			number: item.item_number || null,
			title: titles.get(item.content_object_id) ?? '',
			level: item.level,
			children: buildLevel(item.id),
		}))

	return buildLevel(null)
}
