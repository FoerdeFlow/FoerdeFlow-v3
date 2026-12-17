import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm'
import { z } from 'zod'

/**
 * Reads the pending applications of one kind whose data matches, together with
 * the process they are made in, newest first.
 *
 * @param database - The database to read in
 * @param table - The table the application writes to
 * @param action - What the application does to it
 * @param field - The field of the data that has to match
 * @param value - The value it has to have
 * @returns The applications the current user may see
 */
async function pendingApplications(
	database: ReturnType<typeof useDatabase>,
	table: 'budgetPlans' | 'budgetPlanItems',
	action: 'create' | 'update',
	field: 'budget' | 'plan',
	value: string,
) {
	const rows = await database
		.select({
			process: workflowProcesses.id,
			createdAt: workflowProcesses.createdAt,
			data: workflowProcessMutations.data,
			workflow: {
				code: workflows.code,
				name: workflows.name,
			},
		})
		.from(workflowProcessMutations)
		.innerJoin(
			workflowMutations,
			eq(workflowProcessMutations.mutation, workflowMutations.id),
		)
		.innerJoin(
			workflowProcesses,
			eq(workflowProcessMutations.process, workflowProcesses.id),
		)
		.innerJoin(workflows, eq(workflowProcesses.workflow, workflows.id))
		.where(and(
			eq(workflowMutations.table, table),
			eq(workflowMutations.action, action),
			eq(workflowProcesses.status, 'pending'),
			// The key is written out, a bound parameter would leave `->>` ambiguous.
			field === 'budget'
				? sql`${workflowProcessMutations.data}->>'budget' = ${value}`
				: sql`${workflowProcessMutations.data}->>'plan' = ${value}`,
		))
		.orderBy(desc(workflowProcesses.createdAt))

	const visible = await Promise.all(rows.map(async (row) => {
		try {
			await checkProcessPermissionTx(database, row.process)
			return row
		} catch{
			return null
		}
	}))

	return visible.filter((row): row is NonNullable<typeof row> => row !== null)
}

/**
 * Lists the titles a journey may be paid from: those of the plan of the budget
 * of the special allocation, or else of the role, that is in force when the
 * journey starts. The applicant need not be allowed to read budget plans, the
 * budget is fixed by the master data anyway.
 *
 * With `pending`, the titles that are still being applied for are offered as
 * well: those a supplement adds to the plan in force and those of a plan that
 * is applied for as a whole and would be in force. They are shaped like an
 * approved title with synthetic ids, and only those of processes the applicant
 * may see are listed, the same as the validator accepts.
 */
export default defineEventHandler(async (event) => {
	requireTravelPerson(event)

	const query = await getValidatedQuery(event, async (data) => await z.strictObject({
		role: idSchema,
		specialAllocation: idSchema.optional(),
		startDate: z.iso.date(),
		pending: z.stringbool().optional(),
	}).parseAsync(data))

	const database = useDatabase()

	const owner = query.specialAllocation
		? await database.query.travelSpecialAllocations.findFirst({
			where: eq(travelSpecialAllocations.id, query.specialAllocation),
			columns: {
				budget: true,
			},
		})
		: await database.query.travelRoles.findFirst({
			where: eq(travelRoles.id, query.role),
			columns: {
				budget: true,
			},
		})
	if(!owner) return []

	const plan = await database.query.budgetPlans.findFirst({
		where: and(
			eq(budgetPlans.budget, owner.budget),
			lte(budgetPlans.startDate, query.startDate),
			gte(budgetPlans.endDate, query.startDate),
		),
		with: {
			budget: true,
			items: {
				columns: {
					id: true,
					ord: true,
					title: true,
					description: true,
					expenses: true,
				},
				orderBy: [ asc(budgetPlanItems.ord) ],
			},
		},
		columns: {
			id: true,
			startDate: true,
			endDate: true,
		},
	})

	const approved = plan
		? plan.items.map((item) => ({
			...item,
			plan: {
				id: plan.id,
				startDate: plan.startDate,
				endDate: plan.endDate,
				budget: plan.budget,
			},
		}))
		: []
	if(!query.pending) return approved

	const supplements = plan
		? (await pendingApplications(database, 'budgetPlanItems', 'update', 'plan', plan.id))
			.flatMap((row) => {
				const parsed = storedBudgetPlanItemsUpdate.safeParse(row.data)
				if(!parsed.success) return []

				// A title the supplement merely changes exists already and is
				// offered among the approved ones.
				return parsed.data.items
					.filter((item) => !item.id)
					.map((item) => ({
						id: `pending:${row.process}:${item.ord}`,
						pending: true as const,
						process: row.process,
						workflow: row.workflow,
						ord: item.ord,
						title: item.title,
						description: item.description,
						expenses: item.expenses ?? null,
						plan: {
							id: plan.id,
							startDate: plan.startDate,
							endDate: plan.endDate,
							budget: plan.budget,
						},
					}))
			})
		: []

	const budget = await database.query.budgets.findFirst({
		where: eq(budgets.id, owner.budget),
	})
	const applications = budget
		? (await pendingApplications(database, 'budgetPlans', 'create', 'budget', owner.budget))
			.flatMap((row) => {
				const parsed = processSchemas.budgetPlans.create.safeParse(row.data)
				if(!parsed.success) return []

				// Coerced from a bare date, so the day is the one of UTC midnight.
				const startDate = parsed.data.startDate.toISOString().slice(0, 10)
				const endDate = parsed.data.endDate.toISOString().slice(0, 10)
				if(query.startDate < startDate || query.startDate > endDate) return []

				return parsed.data.items.map((item) => ({
					id: `pending:${row.process}:${item.ord}`,
					pending: true as const,
					process: row.process,
					workflow: row.workflow,
					ord: item.ord,
					title: item.title,
					description: item.description,
					expenses: item.expenses ?? null,
					plan: {
						id: `pending:${row.process}`,
						pending: true as const,
						process: row.process,
						startDate,
						endDate,
						budget,
					},
				}))
			})
		: []

	return [ ...approved, ...supplements, ...applications ]
})
