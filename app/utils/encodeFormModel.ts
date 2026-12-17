import type {
	BudgetPlanFormModel,
	ExpenseAuthorizationFormModel,
	InvoiceFormModel,
	LongtermContractFormModel,
	PaymentOrderFormModel,
	RepresentationAllowanceFormModel,
	TravelAdvanceFormModel,
	TravelClaimFormModel,
	TravelPermitFormModel,
	WorkflowCustomBudgetPlanItemsFormModel,
	WorkflowCustomCandidateFormModel,
	WorkflowCustomPersonFormModel,
	WorkflowCustomPersonIbanFormModel,
	WorkflowCustomPersonPhotoFormModel,
} from '~/types'

const encoders = {
	candidates: (model: WorkflowCustomCandidateFormModel) => {
		const { photo, ...rest } = model
		return {
			data: JSON.stringify({
				...rest,
				electionCommittee: model.electionCommittee?.id ?? null,
				candidate: model.candidate?.id ?? null,
				course: model.course?.id ?? null,
			}),
			attachment_photo: model.photo instanceof File ? model.photo : undefined,
		}
	},
	budgetPlans: (model: BudgetPlanFormModel) => ({
		data: JSON.stringify({
			...model,
			startDate: serializeDate(model.startDate),
			endDate: serializeDate(model.endDate),
			budget: model.budget?.id ?? null,
		}),
	}),
	budgetPlanItems: (model: WorkflowCustomBudgetPlanItemsFormModel) => ({
		// The budget only narrows down the plans to pick from, and the titles as
		// they stood are read from the plan by the server, so neither travels.
		data: JSON.stringify({
			plan: model.plan?.id ?? null,
			// A title that was added in this session is identified by a symbol,
			// which the server reads as a title that does not exist yet.
			items: model.items.map((item) => ({
				id: typeof item.id === 'string' ? item.id : null,
				ord: item.ord,
				title: item.title,
				description: item.description,
				revenues: item.revenues,
				expenses: item.expenses,
			})),
		}),
	}),
	expenseAuthorizations: (model: ExpenseAuthorizationFormModel) => {
		// A budget plan that is still being applied for has no rows yet, so its
		// item is referenced by the process it is applied for in.
		const pending = model.budgetPlanItem && 'pending' in model.budgetPlanItem
			? model.budgetPlanItem
			: null

		return {
			data: JSON.stringify({
				...model,
				budgetPlanItem: pending ? null : model.budgetPlanItem?.id ?? null,
				pendingBudgetPlanItem: pending
					? { process: pending.process, ord: pending.ord }
					: null,
				budget: model.budget?.id ?? null,
			}),
		}
	},
	paymentOrders: (model: PaymentOrderFormModel) => {
		// Only the fields of the chosen origin and of the chosen kind of recipient
		// travel, the others are cleared: the table only accepts one set of each
		// at a time.
		const planned = model.type === 'planned'
		const reimbursement = model.recipientType === 'reimbursement'

		return {
			data: JSON.stringify({
				...model,
				budgetPlanItem: planned ? model.budgetPlanItem?.id ?? null : null,
				budget: planned ? null : model.budget?.id ?? null,
				expenseAuthorization: model.expenseAuthorization?.id ?? null,
				recipientPerson: reimbursement ? model.recipientPerson?.id ?? null : null,
				recipientName: reimbursement ? null : model.recipientName,
				// Stored without its spaces, the server checks it once more anyway.
				recipientIban: reimbursement ? null : normalizeIban(model.recipientIban) || null,
				purpose: reimbursement ? null : model.purpose,
			}),
		}
	},
	longtermContracts: (model: LongtermContractFormModel) => ({
		data: JSON.stringify({
			...model,
			startDate: serializeDate(model.startDate),
			endDate: serializeDate(model.endDate),
			budget: model.budget?.id ?? null,
		}),
	}),
	invoices: (model: InvoiceFormModel) => {
		const notSubject = model.lines.some((line) => line.vatCategory === 'O')
		const exempt = notSubject || model.lines.some((line) => line.vatCategory === 'E')
		return {
			data: JSON.stringify({
				...model,
				bankAccount: model.bankAccount?.id ?? null,
				deliveryDate: serializeDate(model.deliveryDate),
				periodStartDate: serializeDate(model.periodStartDate),
				periodEndDate: serializeDate(model.periodEndDate),
				buyerVatId: notSubject ? null : model.buyerVatId,
				vatExemptionReasonCode: notSubject
					? invoiceExemptionReasonCodes.O[0]
					: exempt ? model.vatExemptionReasonCode : null,
				vatExemptionReason: exempt ? model.vatExemptionReason : null,
				lines: model.lines.map(({ id: _id, ...line }) => ({
					...line,
					vatRate: line.vatCategory === 'S'
						? line.vatRate
						: line.vatCategory === 'E' ? 0 : null,
				})),
			}),
		}
	},
	representationAllowances: (model: RepresentationAllowanceFormModel) => ({
		data: JSON.stringify({
			title: model.title,
			description: model.description,
			periodUnit: model.periodUnit,
			startDate: serializeDate(model.startDate),
			endDate: model.periodUnit === 'once' ? null : serializeDate(model.endDate),
			recipients: model.recipients.map((recipient) => ({
				ord: recipient.ord,
				person: recipient.person?.id ?? null,
				amount: recipient.amount,
			})),
		}),
	}),
	travelPermits: (model: TravelPermitFormModel) => {
		// A budget plan that is still being applied for has no rows yet, so its
		// title is referenced by the process it is applied for in.
		const chosen = model.type === 'planned' ? model.budgetPlanItem : null
		const pending = chosen && 'pending' in chosen ? chosen : null

		return {
			data: JSON.stringify({
				traveler: model.traveler?.id ?? null,
				role: model.role?.id ?? null,
				specialAllocation: model.specialAllocation?.id ?? null,
				title: model.title,
				description: model.description,
				origin: model.origin,
				destination: model.destination,
				startDate: serializeDate(model.startDate),
				endDate: serializeDate(model.endDate),
				transportMode: model.transportMode?.id ?? null,
				// Only asked for where the means of transport needs it, a reason
				// left over from another one is dropped.
				transportReason: model.transportMode?.reasonRequired
					? model.transportReason?.id ?? null
					: null,
				type: model.type,
				budgetPlanItem: pending ? null : chosen?.id ?? null,
				pendingBudgetPlanItem: pending
					? { process: pending.process, ord: pending.ord }
					: null,
				items: model.items.map((item) => ({
					ord: item.ord,
					costType: item.costType?.id ?? null,
					description: item.description,
					amount: item.amount,
				})),
			}),
		}
	},
	travelAdvances: (model: TravelAdvanceFormModel) => ({
		data: JSON.stringify({
			permit: model.permit?.id ?? null,
			amount: model.amount,
		}),
	}),
	travelClaims: (model: TravelClaimFormModel) => ({
		data: JSON.stringify({
			permit: model.permit?.id ?? null,
			items: model.items.map((item) => ({
				ord: item.ord,
				permitItem: item.permitItem,
				description: item.description,
				amount: item.amount,
			})),
		}),
	}),
	persons: (model: WorkflowCustomPersonFormModel) => ({
		data: JSON.stringify({
			...model,
			course: model.course?.id ?? null,
		}),
	}),
	personIbans: (model: WorkflowCustomPersonIbanFormModel) => ({
		data: JSON.stringify({
			// Stored without its spaces, the server checks it once more anyway.
			iban: normalizeIban(model.iban) || null,
		}),
	}),
	personPhotos: (model: WorkflowCustomPersonPhotoFormModel) => ({
		// Whose photo it is follows from the initiator, so the mutation itself
		// only carries the file. Without a new photo the attachment is left out
		// entirely, which the process reads as "keep the current one".
		data: JSON.stringify({}),
		...model.photo instanceof File ? { attachment_photo: model.photo } : {},
	}),
} as const

export function encodeFormModel<
	T extends keyof typeof encoders,
>(
	table: T,
	model: Parameters<typeof encoders[T]>[0],
) {
	// @ts-expect-error | TypeScript cannot infer this yet
	return encoders[table](model)
}
