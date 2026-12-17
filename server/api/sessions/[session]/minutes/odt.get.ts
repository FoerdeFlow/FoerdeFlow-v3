import { eq } from 'drizzle-orm'
import { z } from 'zod'

export default defineEventHandler(async (event) => {
	const database = useDatabase()

	const params = await getValidatedRouterParams(event, async (data) => await z.object({
		session: idSchema,
	}).parseAsync(data))

	const session = await database.query.sessions.findFirst({
		where: eq(sessions.id, params.session),
		with: {
			organizationItem: true,
			location: {
				with: {
					parent: true,
				},
				columns: {
					parent: false,
				},
			},
			onlineLocation: {
				with: {
					parent: true,
				},
				columns: {
					parent: false,
				},
			},
		},
		columns: {
			organizationItem: false,
			location: false,
			onlineLocation: false,
		},
	})

	await checkPermission('minutes.create', { organizationItem: session?.organizationItem.id })

	if(!session) {
		throw createError({
			statusCode: 404,
			statusMessage: 'Sitzung nicht gefunden',
			data: {
				sessionId: params.session,
			},
		})
	}

	const client = useOpenslides()
	await client.connect()
	const agenda = await (async () => {
		try {
			const meetingId = await getOpenslidesMeetingId(client, session.organizationItem.id, session.id)
			return await getOpenslidesAgenda(client, meetingId)
		} catch(e: unknown) {
			console.error('Error while loading the agenda from OpenSlides', e)
			throw createError({
				statusCode: 502,
				statusMessage: 'Die Tagesordnung konnte nicht aus OpenSlides geladen werden',
				data: {
					sessionId: session.id,
				},
			})
		}
	})()

	const members = await getSessionMembers(session.id, { isSessionParticipant: true })

	const qualifiedNumber = formatSessionNumber(session.period, session.number)
	const odt = createMinutesOdt({
		organizationItem: session.organizationItem,
		qualifiedNumber,
		plannedDate: session.plannedDate,
		startDate: session.startDate,
		endDate: session.endDate,
		location: formatLocation(session.location),
		onlineLocation: session.onlineLocation ? formatLocation(session.onlineLocation) : null,
		groups: members.groups.map((group) => ({
			name: group.groupName,
			participants: group.members.map((member) => ({
				name: formatPerson(member.person),
				comment: group.membershipComments.get(member.person.id) ?? null,
				status: member.status,
			})),
		})),
		guests: members.guests.map((guest) => ({
			name: formatPerson(guest.person),
			comment: null,
			status: guest.status,
		})),
		agenda,
		logo: await loadOrganizationItemLogo(session.organizationItem.id),
	})

	const filename = `Protokoll-${session.organizationItem.code}-${qualifiedNumber}.odt`
	setHeader(event, 'Content-Type', 'application/vnd.oasis.opendocument.text')
	setHeader(
		event,
		'Content-Disposition',
		`attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
	)
	return odt
})
