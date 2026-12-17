import { and, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm'

import type { DestructureArray } from '#shared/types'

/**
 * Resolves the people who are members of organization items, following
 * memberships of organization items down to their own members. Every person
 * carries the comments of the memberships along that way, outermost first,
 * e.g. the role a person holds.
 *
 * @param organizationItems - The organization items whose members are resolved
 * @param membershipTypes - The membership types to consider, `null` for all
 * @param effectiveDate - The day the memberships must be active on
 * @returns The members with the comments of their memberships
 */
export async function getEffectiveMembersWithComments(
	organizationItems: string[],
	membershipTypes: string[] | null,
	effectiveDate: Date = new Date(),
) {
	const database = useDatabase()

	const members = await database.query.memberships.findMany({
		where: and(
			inArray(memberships.organizationItem, organizationItems),
			...(membershipTypes ? [ inArray(memberships.membershipType, membershipTypes) ] : []),
			or(
				isNull(memberships.startDate),
				lte(memberships.startDate, effectiveDate),
			),
			or(
				isNull(memberships.endDate),
				gt(memberships.endDate, effectiveDate),
			),
		),
		columns: {
			memberType: true,
			memberOrganizationItem: true,
			comment: true,
		},
		with: {
			memberPerson: {
				with: {
					course: true,
				},
				columns: {
					id: true,
					email: true,
					firstName: true,
					lastName: true,
					callName: true,
					gender: true,
					pronouns: true,
				},
			},
		},
	})

	const result: {
		person: NonNullable<DestructureArray<typeof members>['memberPerson']> & {
			displayName: string
		}
		comments: string[]
	}[] = []
	for(const entry of members) {
		const comments = entry.comment?.trim() ? [ entry.comment.trim() ] : []
		switch(entry.memberType) {
			case 'person':
				if(!entry.memberPerson) break
				result.push({ person: withDisplayName(entry.memberPerson), comments })
				break
			case 'organizationItem':
				if(!entry.memberOrganizationItem) break
				result.push(...(await getEffectiveMembersWithComments(
					[ entry.memberOrganizationItem ],
					null,
					effectiveDate,
				)).map((member) => ({
					person: member.person,
					comments: [ ...comments, ...member.comments ],
				})))
				break
		}
	}
	return result
}

export async function getEffectiveMembers(
	organizationItems: string[],
	membershipTypes: string[] | null,
	effectiveDate: Date = new Date(),
) {
	return (await getEffectiveMembersWithComments(organizationItems, membershipTypes, effectiveDate))
		.map((member) => member.person)
}

export async function getEffectiveMemberships(member: {
	type: 'person'
	person: string
} | {
	type: 'organizationItem'
	organizationItem: string
}) {
	const database = useDatabase()

	const members = await database.query.memberships.findMany({
		where: and(
			eq(memberships.memberType, member.type),
			...(member.type === 'person'
				? [
					eq(memberships.memberPerson, member.person),
				]
				: []),
			...(member.type === 'organizationItem'
				? [
					eq(memberships.memberOrganizationItem, member.organizationItem),
				]
				: []),
		),
		columns: {},
		with: {
			membershipType: true,
			organizationItem: true,
		},
	})

	const result = [
		...members,
		...(await Promise.all(
			members.map(async (membership) =>
				await getEffectiveMemberships({
					type: 'organizationItem',
					organizationItem: membership.organizationItem.id,
				}),
			),
		)).flat(),
	] as typeof members

	return result
}
