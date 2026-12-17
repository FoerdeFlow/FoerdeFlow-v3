import { eq } from 'drizzle-orm'

/** A reference to a title of a budget plan that is still being applied for. */
export interface PendingBudgetPlanItemReference {
	/** The process the plan is applied for in. */
	process: string
	/** The ordinal of the title within that plan. */
	ord: number
}

/** The plan a referenced title will belong to once it is approved. */
export interface PendingBudgetPlanOfItem {
	budget: string
	startDate: string
	endDate: string
}

/**
 * Reads the plan a process applies for, so that a reference to one of its
 * titles can be checked against the origin of the applicant and against the
 * period it is meant for.
 *
 * A plan is either applied for as a whole or changed through a supplement, and
 * both carry their titles in the data of a single mutation. A title the
 * supplement merely changes exists already and is referenced directly, so only
 * the titles it adds can be referred to as applied for.
 *
 * @param tx - The transaction to read in
 * @param processId - The process the plan is applied for in
 * @param ord - The ordinal of the referenced title within that plan
 * @returns The budget and the period of the plan
 * @throws When the process applies for no such title
 */
async function referencedPendingBudgetPlan(
	tx: ReturnType<typeof useDatabase>,
	processId: string,
	ord: number,
): Promise<PendingBudgetPlanOfItem> {
	const mutations = await tx.query.workflowProcessMutations.findMany({
		where: eq(workflowProcessMutations.process, processId),
		with: {
			mutation: true,
		},
		columns: {
			data: true,
		},
	})
	const applications = mutations.filter((item) =>
		(item.mutation.table === 'budgetPlans' && item.mutation.action === 'create') ||
		(item.mutation.table === 'budgetPlanItems' && item.mutation.action === 'update'))

	const [ application ] = applications
	if(applications.length !== 1 || !application) {
		throw createError({
			statusCode: 400,
			message: 'Der referenzierte Prozess beantragt oder ändert nicht genau einen ' +
				'Haushaltsplan',
		})
	}

	const missing = createError({
		statusCode: 400,
		message: 'Der referenzierte Haushaltstitel kommt im beantragten Haushaltsplan nicht vor',
	})

	if(application.mutation.table === 'budgetPlans') {
		const parsed = processSchemas.budgetPlans.create.safeParse(application.data)
		if(!parsed.success || !parsed.data.items.some((item) => item.ord === ord)) throw missing
		return {
			budget: parsed.data.budget,
			// Coerced from a bare date, so the day is the one of UTC midnight.
			startDate: parsed.data.startDate.toISOString().slice(0, 10),
			endDate: parsed.data.endDate.toISOString().slice(0, 10),
		}
	}

	const parsed = storedBudgetPlanItemsUpdate.safeParse(application.data)
	if(!parsed.success) throw missing

	const item = parsed.data.items.find((entry) => entry.ord === ord)
	if(!item) throw missing
	if(item.id) {
		throw createError({
			statusCode: 400,
			message: 'Der referenzierte Haushaltstitel besteht bereits und ist unmittelbar ' +
				'auszuwählen',
		})
	}

	const plan = await tx.query.budgetPlans.findFirst({
		where: eq(budgetPlans.id, parsed.data.plan),
		columns: {
			budget: true,
			startDate: true,
			endDate: true,
		},
	})
	if(!plan) {
		throw createError({
			statusCode: 400,
			message: 'Der Haushaltsplan, der durch den referenzierten Prozess geändert wird, ' +
				'wurde nicht gefunden',
		})
	}

	return plan
}

/**
 * Checks a reference to a title of a budget plan that is still being applied
 * for and reads the plan the title will belong to.
 *
 * Probing foreign process ids must not be possible, so the reference is only
 * accepted if the applicant may see the process it points at. An application
 * that was turned down can no longer pay for anything.
 *
 * @param tx - The transaction to read in
 * @param reference - The referenced process and the ordinal within its plan
 * @returns The budget and the period of the plan
 * @throws When the process may not be seen, was turned down or applies for no
 * such title
 */
export async function checkPendingBudgetPlanItem(
	tx: ReturnType<typeof useDatabase>,
	reference: PendingBudgetPlanItemReference,
) {
	await checkProcessPermissionTx(tx, reference.process)

	const referenced = await tx.query.workflowProcesses.findFirst({
		where: eq(workflowProcesses.id, reference.process),
		columns: {
			status: true,
		},
	})
	if(referenced?.status === 'failed') {
		throw createError({
			statusCode: 400,
			message: 'Der Antrag auf Genehmigung des referenzierten Haushaltsplans ' +
				'wurde abgelehnt',
		})
	}

	return await referencedPendingBudgetPlan(tx, reference.process, reference.ord)
}
