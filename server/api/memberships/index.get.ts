import { existsSync } from 'node:fs'
import z from 'zod'

import type { DestructureArray } from '#shared/types'

export default defineEventHandler(async (event) => {
	const query = await getValidatedQuery(event, async (data) => await z.object({
		organizationItem: z.uuid(),
		filter: z.enum([ 'active' ]).optional(),
	}).parseAsync(data))

	await checkPermission('memberships.read', { organizationItem: query.organizationItem })

	const database = useDatabase()
	const now = new Date()

	const memberships = await database.query.memberships.findMany({
		// "active" follows the rule of `getEffectiveMembers`: a membership counts
		// from its start up to, but not including, its end.
		where: (memberships, { and, eq, gt, isNull, lte, or }) => and(
			eq(memberships.organizationItem, query.organizationItem),
			query.filter === 'active'
				? and(
					or(isNull(memberships.startDate), lte(memberships.startDate, now)),
					or(isNull(memberships.endDate), gt(memberships.endDate, now)),
				)
				: undefined,
		),
		with: {
			membershipType: true,
			endReason: true,
			memberPerson: {
				with: {
					course: true,
				},
				columns: {
					id: true,
					firstName: true,
					lastName: true,
					callName: true,
					gender: true,
					pronouns: true,
				},
			},
			memberOrganizationItem: true,
		},
		columns: {
			organizationItem: false,
			membershipType: false,
			memberPerson: false,
			memberOrganizationItem: false,
			endReason: false,
		},
	})

	const result = memberships.map((membership) => ({
		...membership,
		memberPerson: membership.memberPerson
			? {
				...withDisplayName(membership.memberPerson),
				hasPhoto: existsSync(`./data/${membership.memberPerson.id}`),
			}
			: null,
	}))

	return result as (DestructureArray<typeof result> & (
		{
			memberType: 'person'
			memberPerson: Exclude<
				(DestructureArray<typeof result>)['memberPerson'],
				null
			>
			memberOrganizationItem: null
		} | {
			memberType: 'organizationItem'
			memberPerson: null
			memberOrganizationItem: Exclude<
				(DestructureArray<typeof result>)['memberOrganizationItem'],
				null
			>
		}
	))[]
})
