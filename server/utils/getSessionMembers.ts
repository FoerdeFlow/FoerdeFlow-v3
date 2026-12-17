import { and, eq } from 'drizzle-orm'

export async function getSessionMembers(
	sessionId: string,
	filter: {
		isSessionParticipant?: boolean
	} = {},
) {
	const database = useDatabase()

	const session = await database.query.sessions.findFirst({
		where: eq(sessions.id, sessionId),
		with: {
			organizationItem: true,
		},
		columns: {
			organizationItem: false,
		},
	})

	if(!session) {
		throw createError({
			statusCode: 404,
			statusMessage: 'Sitzung nicht gefunden',
			data: {
				sessionId,
			},
		})
	}

	const groups = await database.query.organizationItemGroups.findMany({
		where: and(
			eq(organizationItemGroups.organizationItem, session.organizationItem.id),
			...(typeof filter.isSessionParticipant === 'boolean'
				? [
					eq(organizationItemGroups.isSessionParticipant, filter.isSessionParticipant),
				]
				: []),
		),
		with: {
			members: {
				columns: {
					organizationItemGroup: false,
				},
			},
		},
		columns: {
			organizationItem: false,
			isSessionParticipant: false,
		},
	})

	const attendances = (await database.query.sessionAttendances.findMany({
		where: eq(sessionAttendances.session, session.id),
		columns: {
			id: true,
			status: true,
		},
		with: {
			person: true,
		},
	})).map((attendance) => ({
		...attendance,
		person: withDisplayName(attendance.person),
	}))

	const groupsWithStatus = await Promise.all(groups.map(async (group) => {
		const effectiveMembers = (await Promise.all(group.members.map(async (member) =>
			await getEffectiveMembersWithComments(
				[ member.organizationItem ],
				[ member.membershipType ],
				session.plannedDate,
			),
		))).flat()

		// A person reached by several memberships gets the comments of every way.
		const membershipComments = new Map<string, string>()
		for(const { person, comments } of effectiveMembers) {
			if(!comments.length) continue
			const comment = comments.join(' · ')
			const known = membershipComments.get(person.id)
			if(known?.split('; ').includes(comment)) continue
			membershipComments.set(person.id, known ? `${known}; ${comment}` : comment)
		}

		return {
			id: group.id,
			groupName: group.groupName,
			roleName: group.roleName,
			members: effectiveMembers
				.map(({ person }) => attendances
					.find((attendance) => attendance.person.id === person.id) ??
					{
						id: null,
						person,
						status: null,
					},
				)
				.sort(({ person: a }, { person: b }) => sortPerson(a, b)),
			/** The comments of the memberships by person, e.g. the role they hold */
			membershipComments,
		}
	}))

	return {
		groups: groupsWithStatus,
		guests: attendances
			.filter((attendance) => !groupsWithStatus
				.some((group) => group.members
					.some((member) => member.id === attendance.id),
				),
			)
			.sort(({ person: a }, { person: b }) => sortPerson(a, b)),
	}
}
