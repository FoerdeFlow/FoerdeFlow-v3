import type z from 'zod'

import { and, eq, gt, inArray, type InferInsertModel, isNull, or, sql } from 'drizzle-orm'
import { access, copyFile } from 'node:fs/promises'
import { mapGender } from 'openslides-client/utils/mapGender'

async function createCandidate(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: z.infer<typeof processSchemas.candidates.create>,
	processMetadata: {
		id: string
		mutationId: string
		initiatorPerson: string
	},
) {
	const [ result ] = await tx
		.insert(electionProposals)
		.values({
			electionCommittee: data.electionCommittee,
			submitter: processMetadata.initiatorPerson,
		})
		.returning({ id: electionProposals.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Wahlvorschlag konnte nicht erstellt werden',
		})
	}

	await tx.update(persons).set({
		matriculationNumber: data.matriculationNumber,
		postalAddress: data.postalAddress,
		callName: data.callName,
		pronouns: data.pronouns,
		course: data.course,
	}).where(eq(persons.id, data.candidate))

	const [ candidate ] = await tx.insert(candidates).values({
		electionProposal: result.id,
		candidate: data.candidate,
		applicationLetter: data.applicationLetter,
	}).returning({ id: candidates.id })

	await copyFile(
		`./data/${processMetadata.id}_${processMetadata.mutationId}_photo`,
		`./data/${data.candidate}`,
	)

	return candidate?.id ?? null
}

async function createBudgetPlan(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<
		InferInsertModel<typeof budgetPlans>,
		'id'
	> & {
		items: Omit<
			InferInsertModel<typeof budgetPlanItems>,
			'id' | 'budgetPlan'
		>[]
	},
) {
	const [ result ] = await tx
		.insert(budgetPlans)
		.values(data)
		.returning({ id: budgetPlans.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Haushaltsplan konnte nicht erstellt werden',
		})
	}

	for(const item of data.items) {
		await tx.insert(budgetPlanItems).values({
			...item,
			plan: result.id,
		})
	}

	return result.id
}

/**
 * Resolves a reference to an item of a budget plan that was still being applied
 * for when the reference was made.
 *
 * The plan of the referenced process exists by now, because a process is only
 * completed once every process it depends on is. Its rows are found through the
 * `dataId` its mutation was given when it was applied, no matter whether the
 * plan was applied for as a whole or a supplement added the title to a plan
 * that already existed: both mutations report the plan as their `dataId`.
 *
 * @param tx - The transaction to resolve in
 * @param reference - The referenced process and the ordinal within its plan
 * @returns The id of the budget plan item the reference points at
 */
async function resolvePendingBudgetPlanItem(
	tx: ReturnType<typeof useDatabase>,
	reference: { process: string, ord: number },
) {
	const mutations = await tx.query.workflowProcessMutations.findMany({
		where: eq(workflowProcessMutations.process, reference.process),
		with: {
			mutation: true,
		},
		columns: {
			dataId: true,
		},
	})
	const plan = mutations.find((item) =>
		(item.mutation.table === 'budgetPlans' && item.mutation.action === 'create') ||
		(item.mutation.table === 'budgetPlanItems' && item.mutation.action === 'update'))

	if(!plan?.dataId) {
		throw createError({
			statusCode: 409,
			message: 'Der beantragte Haushaltsplan, aus dem bezahlt werden soll, wurde ' +
				'nicht angelegt oder geändert',
			data: { process: reference.process },
		})
	}

	const item = await tx.query.budgetPlanItems.findFirst({
		where: and(
			eq(budgetPlanItems.plan, plan.dataId),
			eq(budgetPlanItems.ord, reference.ord),
		),
		columns: {
			id: true,
		},
	})
	if(!item) {
		throw createError({
			statusCode: 409,
			message: 'Der Haushaltstitel, aus dem bezahlt werden soll, kommt im ' +
				'genehmigten Haushaltsplan nicht vor',
			data: { process: reference.process, ord: reference.ord },
		})
	}

	return item.id
}

async function createExpenseAuthorization(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<
		InferInsertModel<typeof expenseAuthorizations>,
		'id'
	> & {
		pendingBudgetPlanItem?: { process: string, ord: number } | null
		items: Omit<
			InferInsertModel<typeof expenseAuthorizationItems>,
			'id' | 'expenseAuthorization'
		>[]
	},
	processMetadata: {
		meta: unknown
	},
) {
	const type =
		typeof processMetadata.meta === 'object' &&
			processMetadata.meta &&
			'type' in processMetadata.meta &&
			processMetadata.meta.type
			? processMetadata.meta.type as 'planned' | 'reserve'
			: data.type ?? 'planned'

	const { pendingBudgetPlanItem, ...values } = data
	const budgetPlanItem = pendingBudgetPlanItem
		? await resolvePendingBudgetPlanItem(tx, pendingBudgetPlanItem)
		: values.budgetPlanItem ?? null

	const [ result ] = await tx
		.insert(expenseAuthorizations)
		.values({ ...values, budgetPlanItem, type })
		.returning({ id: expenseAuthorizations.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Auslagengenehmigung konnte nicht erstellt werden',
		})
	}

	for(const item of data.items) {
		await tx.insert(expenseAuthorizationItems).values({
			...item,
			expenseAuthorization: result.id,
		})
	}

	return result.id
}

/**
 * Writes a payment order that was applied for.
 *
 * Where the money comes from and who receives it are part of the application
 * itself, so both are taken from the input. A workflow that wants to fix either
 * of them does so with a preset on the field.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, a payment order is always created anew
 * @param data - The data of the mutation
 * @returns The id of the payment order that was created
 */
async function createPaymentOrder(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<InferInsertModel<typeof paymentOrders>, 'id'>,
) {
	const [ result ] = await tx
		.insert(paymentOrders)
		.values(data)
		.returning({ id: paymentOrders.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Zahlungsanweisung konnte nicht erstellt werden',
		})
	}

	return result.id
}

/**
 * Converts a date of the stored process data to the day it stands for.
 *
 * @param value - The date as stored, an ISO timestamp at midnight UTC
 * @returns The day as `YYYY-MM-DD`
 */
function processDataDay(value: string | null) {
	return value ? new Date(value).toISOString().slice(0, 10) : null
}

/**
 * Issues an invoice: the number, the issue date and the due date are assigned
 * now, and the data of the seller and the bank details are copied into it, so
 * that the invoice stays as it was sent.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, an invoice is always created anew
 * @param data - The data of the mutation
 * @returns The id of the invoice that was created
 */
async function createInvoice(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<InvoiceCreateData, 'deliveryDate' | 'periodStartDate' | 'periodEndDate'> & {
		organizationItem: string
		deliveryDate: string | null
		periodStartDate: string | null
		periodEndDate: string | null
	},
) {
	const { lines, ...invoice } = data

	const organizationItem = await tx.query.organizationItems.findFirst({
		where: eq(organizationItems.id, data.organizationItem),
		columns: { name: true },
	})
	const account = await tx.query.bankAccounts.findFirst({
		where: eq(bankAccounts.id, data.bankAccount),
		columns: { name: true, iban: true },
	})
	if(!organizationItem || !account) {
		throw createError({
			statusCode: 409,
			statusMessage: 'Organisationseinheit oder Bankkonto der Rechnung existieren nicht mehr',
		})
	}

	const seller = await readInvoiceSeller(tx, organizationItem.name)
	const violations = invoiceSellerViolations(seller, lines.map((line) => line.vatCategory))
	if(violations.length > 0) {
		throw createError({
			statusCode: 409,
			statusMessage: 'Die Angaben zum Rechnungssteller sind unvollständig',
			data: { violations },
		})
	}

	const issueDate = getToday()
	const year = Number(issueDate.slice(0, 4))
	const [ counter ] = await tx
		.insert(invoiceNumberCounters)
		.values({ year, lastNumber: 1 })
		.onConflictDoUpdate({
			target: invoiceNumberCounters.year,
			set: { lastNumber: sql`${invoiceNumberCounters.lastNumber} + 1` },
		})
		.returning({ lastNumber: invoiceNumberCounters.lastNumber })
	const settingsRow = await tx.query.settings.findFirst({
		columns: { invoiceNumberPrefix: true },
	})
	const number = formatInvoiceNumber(settingsRow?.invoiceNumberPrefix ?? '', year, counter?.lastNumber ?? 1)

	const totals = calculateInvoiceTotals(lines)
	const exempt = lines.some((line) => line.vatCategory !== 'S')
	const [ result ] = await tx
		.insert(invoices)
		.values({
			...invoice,
			number,
			issueDate,
			dueDate: invoiceDueDate(new Date(`${issueDate}T00:00:00Z`), data.paymentTermDays)
				.toISOString().slice(0, 10),
			deliveryDate: processDataDay(data.deliveryDate),
			periodStartDate: processDataDay(data.periodStartDate),
			periodEndDate: processDataDay(data.periodEndDate),
			// A buyer of an invoice that is not subject to VAT has no VAT
			// identifier on it (BR-O-2), the reason of an exemption only goes with
			// the categories that need one.
			buyerVatId: lines.some((line) => line.vatCategory === 'O') ? null : data.buyerVatId,
			vatExemptionReasonCode: exempt ? data.vatExemptionReasonCode : null,
			vatExemptionReason: exempt ? data.vatExemptionReason : null,
			seller,
			payeeIban: account.iban,
			payeeName: account.name,
			netAmount: totals.netAmount,
			vatAmount: totals.vatAmount,
			totalAmount: totals.totalAmount,
		})
		.returning({ id: invoices.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Rechnung konnte nicht erstellt werden',
		})
	}

	await tx.insert(invoiceLines).values(lines.map((line) => ({
		...line,
		invoice: result.id,
		netAmount: invoiceLineNetAmount(line),
		vatRate: line.vatCategory === 'O' ? null : line.vatCategory === 'E' ? 0 : line.vatRate,
	})))

	return result.id
}

async function createLongtermContract(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<
		InferInsertModel<typeof longtermContracts>,
		'id'
	> & {
		items: Omit<
			InferInsertModel<typeof longtermContractItems>,
			'id' | 'longtermContract'
		>[]
	},
) {
	const [ result ] = await tx
		.insert(longtermContracts)
		.values(data)
		.returning({ id: longtermContracts.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Langzeitvertrag konnte nicht erstellt werden',
		})
	}

	for(const item of data.items) {
		await tx.insert(longtermContractItems).values({
			...item,
			longtermContract: result.id,
		})
	}

	return result.id
}

function previousDay(date: string) {
	const value = new Date(date)
	if(Number.isNaN(value.getTime())) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Ungültiges Startdatum der Aufwandsentschädigung',
			data: { startDate: date },
		})
	}

	value.setUTCDate(value.getUTCDate() - 1)
	return value.toISOString().slice(0, 10)
}

async function createRepresentationAllowance(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<
		InferInsertModel<typeof representationAllowances>,
		'id'
	> & {
		recipients: Omit<
			InferInsertModel<typeof representationAllowanceRecipients>,
			'id' | 'representationAllowance'
		>[]
	},
) {
	if(data.periodUnit !== 'once') {
		const endDate = previousDay(data.startDate)

		const running = await tx.query.representationAllowances.findMany({
			where: and(
				eq(representationAllowances.organizationItem, data.organizationItem),
				eq(representationAllowances.periodUnit, 'month'),
				or(
					isNull(representationAllowances.endDate),
					gt(representationAllowances.endDate, endDate),
				),
			),
			columns: {
				id: true,
				startDate: true,
			},
		})

		const conflicting = running.find((item) => item.startDate >= endDate)
		if(conflicting) {
			throw createError({
				statusCode: 409,
				statusMessage: 'Die bestehende Aufwandsentschädigung kann nicht zum Tag vor ' +
					'Inkrafttreten der neuen beendet werden, weil sie nicht früher beginnt',
				data: {
					representationAllowanceId: conflicting.id,
					existingStartDate: conflicting.startDate,
					newEndDate: endDate,
				},
			})
		}

		if(running.length > 0) {
			await tx
				.update(representationAllowances)
				.set({ endDate })
				.where(inArray(
					representationAllowances.id,
					running.map((item) => item.id),
				))
		}
	}

	const [ result ] = await tx
		.insert(representationAllowances)
		.values(data)
		.returning({ id: representationAllowances.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Aufwandsentschädigung konnte nicht erstellt werden',
		})
	}

	for(const recipient of data.recipients) {
		await tx.insert(representationAllowanceRecipients).values({
			...recipient,
			representationAllowance: result.id,
		})
	}

	return result.id
}

/**
 * Writes a permit for an official journey that was granted, with its lines.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, a permit is always created anew
 * @param data - The data of the mutation, with its budget and its sum
 * @returns The id of the permit that was created
 */
async function createTravelPermit(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<InferInsertModel<typeof travelPermits>, 'id'> & {
		pendingBudgetPlanItem?: { process: string, ord: number } | null
		items: Omit<InferInsertModel<typeof travelPermitItems>, 'id' | 'permit'>[]
	},
) {
	const { items, pendingBudgetPlanItem, ...permit } = data
	// The plan the title was applied for in is approved by now, see
	// `checkProcessDependencies`, so the title can be looked up.
	const budgetPlanItem = pendingBudgetPlanItem
		? await resolvePendingBudgetPlanItem(tx, pendingBudgetPlanItem)
		: permit.budgetPlanItem ?? null
	const [ result ] = await tx
		.insert(travelPermits)
		.values({ ...permit, budgetPlanItem })
		.returning({ id: travelPermits.id })

	if(!result) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Dienstreisegenehmigung konnte nicht erstellt werden',
		})
	}

	await tx.insert(travelPermitItems).values(items.map((item) => ({
		...item,
		permit: result.id,
	})))

	return result.id
}

/**
 * Writes an advance that was granted on a permit. A claim made in the meantime
 * already set off the costs, so an advance is no longer possible then.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, an advance is always created anew
 * @param data - The data of the mutation
 * @returns The id of the advance that was created
 */
async function createTravelAdvance(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: Omit<InferInsertModel<typeof travelAdvances>, 'id'>,
) {
	const claim = await tx.query.travelClaims.findFirst({
		where: eq(travelClaims.permit, data.permit),
		columns: {
			id: true,
		},
	})
	if(claim) {
		throw createError({
			statusCode: 409,
			statusMessage: 'Für diese Dienstreise wurde die Erstattung bereits beantragt',
		})
	}

	const [ result ] = await tx
		.insert(travelAdvances)
		.values(data)
		.onConflictDoNothing()
		.returning({ id: travelAdvances.id })

	if(!result) {
		throw createError({
			statusCode: 409,
			statusMessage: 'Auf diese Dienstreisegenehmigung wurde bereits ein Vorschuss gezahlt',
		})
	}

	return result.id
}

/**
 * Writes a claim that was approved, with its costs. The amounts are computed
 * anew, as an advance may have been granted after the claim was submitted.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, a claim is always created anew
 * @param data - The data of the mutation
 * @returns The id of the claim that was created
 */
async function createTravelClaim(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: {
		permit: string
		items: Omit<InferInsertModel<typeof travelClaimItems>, 'id' | 'claim'>[]
	},
) {
	const permit = await tx.query.travelPermits.findFirst({
		where: eq(travelPermits.id, data.permit),
		with: {
			items: {
				columns: {
					id: true,
					amount: true,
				},
			},
			advance: {
				columns: {
					amount: true,
				},
			},
		},
		columns: {},
	})
	if(!permit) {
		throw createError({
			statusCode: 500,
			statusMessage: 'Die Dienstreisegenehmigung der Erstattung wurde nicht gefunden',
		})
	}

	const { requestedAmount, amount } = travelClaimAmounts(permit.items, data.items)

	const [ result ] = await tx
		.insert(travelClaims)
		.values({
			permit: data.permit,
			requestedAmount,
			amount,
			payoutAmount: currencySum(amount, -(permit.advance?.amount ?? 0)),
		})
		.onConflictDoNothing()
		.returning({ id: travelClaims.id })

	if(!result) {
		throw createError({
			statusCode: 409,
			statusMessage: 'Für diese Dienstreise wurde die Erstattung bereits beantragt',
		})
	}

	await tx.insert(travelClaimItems).values(data.items.map((item) => ({
		ord: item.ord,
		permitItem: item.permitItem,
		description: item.description,
		amount: item.amount,
		claim: result.id,
	})))

	return result.id
}

/**
 * Writes the data a person adjusted about themselves.
 *
 * The whole set of fields is written, not only the ones that were changed. The
 * form starts out with the values the person has at the moment, so everything
 * that was left untouched is written back unchanged.
 *
 * The name, the pronouns and the gender are shown in OpenSlides as well, so a
 * change to any of them is carried over there. A person without an account in
 * OpenSlides has nothing to carry over to.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, the person exists before the process
 * @param data - The data of the mutation, with the person it applies to
 * @returns The id of the person whose data was written
 */
async function updatePerson(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: z.infer<typeof processSchemas.persons.update> & { person: string },
) {
	const person = await tx.query.persons.findFirst({
		where: eq(persons.id, data.person),
		columns: {
			firstName: true,
			lastName: true,
			email: true,
			callName: true,
			pronouns: true,
			gender: true,
		},
	})
	if(!person) {
		throw createError({
			statusCode: 409,
			message: 'Die Person, deren Daten geändert werden sollten, existiert nicht mehr',
			data: { personId: data.person },
		})
	}

	await tx.update(persons).set({
		callName: data.callName,
		pronouns: data.pronouns,
		gender: data.gender,
		matriculationNumber: data.matriculationNumber,
		course: data.course,
		postalAddress: data.postalAddress,
	}).where(eq(persons.id, data.person))

	const concernsOpenslides =
		person.callName !== data.callName ||
		person.pronouns !== data.pronouns ||
		person.gender !== data.gender
	if(concernsOpenslides) {
		const client = useOpenslides()
		await client.connect()
		const id = await getOpenslidesPersonId(client, person.email)
		if(id) {
			await client.user.update({
				id,
				first_name: data.callName ?? person.firstName,
				last_name: person.lastName,
				pronoun: data.pronouns ?? '',
				...(data.gender ? { gender_id: mapGender(data.gender) } : {}),
			})
		}
	}

	return data.person
}

/**
 * Writes the bank details a person handed in.
 *
 * The IBAN was already checked against its check digits and stripped of its
 * spaces when the process was created, so it is stored as it comes.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, the person exists before the process
 * @param data - The data of the mutation, with the person it applies to
 * @returns The id of the person whose IBAN was written
 */
async function updatePersonIban(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: z.infer<typeof processSchemas.personIbans.update> & { person: string },
) {
	await tx.update(persons).set({
		iban: data.iban,
	}).where(eq(persons.id, data.person))

	return data.person
}

/**
 * Puts the photo a person handed in during the process in place of their
 * current one.
 *
 * Handing in no photo is allowed and means that the current one stays, so a
 * mutation without an attachment does nothing.
 *
 * @param _tx - Unused, the photo is not stored in the database
 * @param _dataId - Unused, the person exists before the process
 * @param data - The data of the mutation, with the person it applies to
 * @param processMetadata - The process and the mutation the photo came with
 * @returns The id of the person the mutation applies to
 */
async function updatePersonPhoto(
	_tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: { person: string },
	processMetadata: {
		id: string
		mutationId: string
	},
) {
	const source = `./data/${processMetadata.id}_${processMetadata.mutationId}_photo`
	const handedIn = await access(source).then(() => true).catch(() => false)

	if(handedIn) {
		await copyFile(source, `./data/${data.person}`)
	}

	return data.person
}

/**
 * Writes the titles an approved application changed a budget plan to.
 *
 * The change is written the same way the direct way writes it, so that an
 * application never leaves the plan in a state the other way could not.
 *
 * @param tx - The transaction to write in
 * @param _dataId - Unused, the plan exists before the process
 * @param data - The data of the mutation, with the plan it applies to
 * @returns The id of the plan whose titles were written
 */
async function updateBudgetPlanItems(
	tx: ReturnType<typeof useDatabase>,
	_dataId: string | null,
	data: z.infer<typeof processSchemas.budgetPlanItems.update>,
) {
	const plan = await tx.query.budgetPlans.findFirst({
		where: eq(budgetPlans.id, data.plan),
		columns: {
			id: true,
		},
	})
	if(!plan) {
		throw createError({
			statusCode: 409,
			message: 'Der Haushaltsplan, dessen Titel geändert werden sollten, existiert nicht mehr',
			data: { budgetPlanId: data.plan },
		})
	}

	await writeBudgetPlanItems(tx, data.plan, data.items)

	return data.plan
}

export async function applyProcessMutations(
	tx: ReturnType<typeof useDatabase>,
	processId: string,
) {
	const processMetadata = await tx.query.workflowProcesses.findFirst({
		where: eq(workflowProcesses.id, processId),
		columns: {
			id: true,
			initiatorType: true,
			initiatorPerson: true,
			initiatorOrganizationItem: true,
		},
	})

	const mutations = await tx.query.workflowProcessMutations.findMany({
		where: eq(workflowProcessMutations.process, processId),
		with: {
			mutation: true,
		},
		columns: {
			id: true,
			dataId: true,
			data: true,
		},
	})

	for(const mutation of mutations) {
		const handler = {
			candidates: {
				create: createCandidate,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			budgetPlans: {
				create: createBudgetPlan,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			budgetPlanItems: {
				create: () => { /**/ },
				update: updateBudgetPlanItems,
				delete: () => { /**/ },
			},
			expenseAuthorizations: {
				create: createExpenseAuthorization,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			paymentOrders: {
				create: createPaymentOrder,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			invoices: {
				create: createInvoice,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			longtermContracts: {
				create: createLongtermContract,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			representationAllowances: {
				create: createRepresentationAllowance,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			travelPermits: {
				create: createTravelPermit,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			travelAdvances: {
				create: createTravelAdvance,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			travelClaims: {
				create: createTravelClaim,
				update: () => { /**/ },
				delete: () => { /**/ },
			},
			persons: {
				create: () => { /**/ },
				update: updatePerson,
				delete: () => { /**/ },
			},
			personIbans: {
				create: () => { /**/ },
				update: updatePersonIban,
				delete: () => { /**/ },
			},
			personPhotos: {
				create: () => { /**/ },
				update: updatePersonPhoto,
				delete: () => { /**/ },
			},
		}[mutation.mutation.table]?.[mutation.mutation.action]

		if(!handler) {
			continue
		}

		// @ts-expect-error | Data is untyped in database
		const dataId = await handler(tx, mutation.dataId, mutation.data, {
			...processMetadata,
			mutationId: mutation.mutation.id,
			meta: mutation.mutation.meta,
		})

		// From now on the mutation refers to the row it created. That is how a
		// process finds the data of an application it depends on, once that
		// application has been approved.
		if(typeof dataId === 'string') {
			await tx
				.update(workflowProcessMutations)
				.set({ dataId })
				.where(eq(workflowProcessMutations.id, mutation.id))
		}
	}
}
