import type z from 'zod'

import { eq } from 'drizzle-orm'

export interface MutationContext {
	initiatorType: 'person' | 'organizationItem'
	initiatorPerson: string | null
	initiatorOrganizationItem: string | null
	meta: unknown
	/**
	 * The day the data counts as submitted on. A correction keeps the day the
	 * process was created, so that a deadline does not catch up with it.
	 */
	now: Date
}

/**
 * Returns the person a mutation about own data applies to.
 *
 * Own data may only ever be changed by the person themselves, so the person is
 * taken from the initiator instead of from the input. A process that was
 * started for an organization item can therefore not carry such a mutation.
 *
 * @param context - The context of the mutation
 * @returns The id of the person whose data is changed
 */
function requireInitiatorPerson(context: MutationContext) {
	if(context.initiatorType !== 'person' || !context.initiatorPerson) {
		throw createError({
			statusCode: 400,
			statusMessage: 'Die eigenen Daten können nur von der Person selbst geändert werden',
		})
	}

	return context.initiatorPerson
}

export const processValidators = {
	budgetPlans: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.budgetPlans.create>,
		context: MutationContext,
	) => {
		await checkBudgetOrigin(tx, data, context)
		return data
	},
	budgetPlanItems: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.budgetPlanItems.update>,
		context: MutationContext,
	) => {
		const plan = await tx.query.budgetPlans.findFirst({
			where: eq(budgetPlans.id, data.plan),
			with: {
				items: {
					columns: {
						plan: false,
					},
					orderBy: (items, { asc }) => [ asc(items.ord) ],
				},
			},
		})
		if(!plan) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Der zu ändernde Haushaltsplan wurde nicht gefunden',
				data: { budgetPlanId: data.plan },
			})
		}

		// The plan stands in for its budget, so that a workflow which ties the
		// mutation to the initiator keeps doing so.
		await checkBudgetOrigin(tx, { budget: plan.budget }, context)

		const known = new Set(plan.items.map((item) => item.id))
		const foreign = data.items.find((item) => item.id && !known.has(item.id))
		if(foreign) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Ein geänderter Haushaltstitel gehört nicht zu diesem Haushaltsplan',
				data: { budgetPlanItemId: foreign.id },
			})
		}

		// Reported here as well as when the change is applied, so that the
		// regular case is caught while the application is still being written.
		await checkBudgetPlanItemsDroppable(tx, plan.items, data.items)

		return {
			...data,
			budget: plan.budget,
			// The titles as they stand now travel with the application, so that
			// the motion text keeps showing what was changed even after the
			// change was applied and a dropped title no longer exists.
			previous: {
				startDate: plan.startDate,
				endDate: plan.endDate,
				items: plan.items,
			},
		}
	},
	expenseAuthorizations: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.expenseAuthorizations.create>,
		context: MutationContext,
	) => {
		await checkBudgetOrigin(tx, data, context)

		const maximumAmount = metaAmount(context.meta, 'maximumAmount')
		if(maximumAmount !== null && data.amount > maximumAmount) {
			throw createError({
				statusCode: 403,
				statusMessage: 'Der Höchstbetrag der Ausgabeermächtigung wird überschritten',
				data: { maximumAmount, amount: data.amount },
			})
		}

		const reference = data.pendingBudgetPlanItem
		if(!reference) return data

		// The title is not in the database yet, so the budget of the plan it is
		// applied for stands in for the title the authorization will later
		// point at.
		const { budget } = await checkPendingBudgetPlanItem(tx, reference)
		await checkBudgetOrigin(tx, { budget }, context)

		return data
	},
	paymentOrders: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.paymentOrders.create>,
		context: MutationContext,
	) => {
		await checkBudgetOrigin(tx, data, context)
		await checkPaymentOrderOrigin(tx, data)
		return data
	},
	longtermContracts: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.longtermContracts.create>,
		context: MutationContext,
	) => {
		await checkBudgetOrigin(tx, data, context)
		return data
	},
	representationAllowances: (
		_tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.representationAllowances.create>,
		context: MutationContext,
	) => {
		if(context.initiatorType !== 'organizationItem' || !context.initiatorOrganizationItem) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Eine Aufwandsentschädigung kann nur von einer ' +
					'Organisationseinheit beantragt werden',
			})
		}

		const monthly = data.periodUnit === 'month'
		const maximumPerPerson = metaAmount(context.meta, monthly
			? 'maximumMonthlyAmountPerPerson'
			: 'maximumSingleAmountPerPerson')
		const maximumTotal = metaAmount(context.meta, monthly
			? 'maximumMonthlyAmountTotal'
			: 'maximumSingleAmountTotal')

		if(maximumPerPerson !== null) {
			const exceeding = data.recipients.find((recipient) => recipient.amount > maximumPerPerson)
			if(exceeding) {
				throw createError({
					statusCode: 403,
					statusMessage: 'Der Höchstbetrag je Person wird überschritten',
					data: { maximumPerPerson, amount: exceeding.amount },
				})
			}
		}

		if(maximumTotal !== null) {
			const requested = data.recipients.reduce((sum, recipient) => sum + recipient.amount, 0)
			if(requested > maximumTotal) {
				throw createError({
					statusCode: 403,
					statusMessage: monthly
						? 'Der monatliche Höchstbetrag der Organisationseinheit wird ' +
							'überschritten'
						: 'Der einmalige Höchstbetrag der Organisationseinheit wird ' +
							'überschritten',
					data: { maximumTotal, amount: requested },
				})
			}
		}

		return { ...data, organizationItem: context.initiatorOrganizationItem }
	},
	invoices: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.invoices.create>,
		context: MutationContext,
	) => {
		const organizationItem = context.initiatorOrganizationItem
		if(context.initiatorType !== 'organizationItem' || !organizationItem) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Eine Rechnung kann nur von einer Organisationseinheit ' +
					'gestellt werden',
			})
		}

		const accounts = await readInvoicePayeeAccounts(tx, organizationItem)
		if(!accounts.some((account) => account.id === data.bankAccount)) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Das Bankkonto gehört weder zur Organisationseinheit noch ' +
					'zu einer übergeordneten',
			})
		}

		const seller = await readInvoiceSeller(tx, '')
		const violations = invoiceSellerViolations(seller, data.lines.map((line) => line.vatCategory))
		if(violations.length > 0) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Die Angaben zum Rechnungssteller sind unvollständig',
				data: { violations },
			})
		}

		return { ...data, organizationItem }
	},
	travelPermits: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.travelPermits.create>,
		context: MutationContext,
	) => await checkTravelPermit(tx, data, context),
	travelAdvances: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.travelAdvances.create>,
		context: MutationContext,
	) => {
		const permit = await readTravelPermitOfTraveler(tx, data.permit, context)
		if(permit.advance) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Auf diese Dienstreisegenehmigung wurde bereits ein Vorschuss gezahlt',
			})
		}
		if(permit.claim) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Für diese Dienstreise wurde die Erstattung bereits beantragt',
			})
		}

		const maximumAmount = travelAdvanceMaximum(permit.amount, context.meta)
		if(data.amount > maximumAmount) {
			throw createError({
				statusCode: 403,
				statusMessage: 'Der Vorschuss übersteigt den zulässigen Anteil der geplanten Kosten',
				data: { maximumAmount, amount: data.amount },
			})
		}

		return { ...data, organizationItem: permit.role.organizationItem }
	},
	travelClaims: async (
		tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.travelClaims.create>,
		context: MutationContext,
	) => {
		const permit = await readTravelPermitOfTraveler(tx, data.permit, context)
		if(permit.claim) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Für diese Dienstreise wurde die Erstattung bereits beantragt',
			})
		}

		const window = travelClaimWindow(permit.endDate, context.now)
		if(window !== 'open') {
			throw createError({
				statusCode: 400,
				statusMessage: window === 'early'
					? 'Die Erstattung kann erst nach dem Ende der Dienstreise beantragt werden'
					: 'Die Erstattung war bis zum ' +
						`${formatDate(travelClaimDeadline(permit.endDate))} zu beantragen`,
			})
		}

		const known = new Set(permit.items.map((item) => item.id))
		if(data.items.some((item) => !known.has(item.permitItem))) {
			throw createError({
				statusCode: 400,
				statusMessage: 'Eine Kostenzeile gehört nicht zu dieser Dienstreisegenehmigung',
			})
		}

		const { requestedAmount, amount } = travelClaimAmounts(permit.items, data.items)

		return {
			...data,
			organizationItem: permit.role.organizationItem,
			requestedAmount,
			amount,
			payoutAmount: currencySum(amount, -(permit.advance?.amount ?? 0)),
		}
	},
	persons: (
		_tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.persons.update>,
		context: MutationContext,
	) => ({ ...data, person: requireInitiatorPerson(context) }),
	personIbans: (
		_tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.personIbans.update>,
		context: MutationContext,
	) => ({ ...data, person: requireInitiatorPerson(context) }),
	personPhotos: (
		_tx: ReturnType<typeof useDatabase>,
		data: z.infer<typeof processSchemas.personPhotos.update>,
		context: MutationContext,
	) => ({ ...data, person: requireInitiatorPerson(context) }),
} as const
