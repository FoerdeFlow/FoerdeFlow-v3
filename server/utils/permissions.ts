export const availablePermissions = [
	{
		id: 'organizationTypes.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationTypes.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationTypes.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationTypes.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipTypes.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipTypes.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipTypes.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipTypes.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipEndReasons.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipEndReasons.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipEndReasons.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'membershipEndReasons.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'persons.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'persons.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'persons.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'persons.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'personDetails.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'personBankDetails.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationItems.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationItems.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationItems.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationItems.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'organizationItemGroups.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'organizationItemGroups.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'organizationItemGroups.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'organizationItemGroups.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'memberships.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'memberships.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'memberships.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'memberships.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'texts.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'texts.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'texts.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'texts.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'locations.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'locations.create',
		scope: 'global',
		assignable: true,
	},
	// Deckt auch das Überführen eines Ad-hoc-Ortes in eine richtige Ortsart und
	// das Zusammenführen zweier Orte ab.
	{
		id: 'locations.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'locations.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'sessions.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'sessions.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'sessions.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'sessions.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'events.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'events.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'events.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'events.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'inventoryItems.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'inventoryItems.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'inventoryItems.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'inventoryItems.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'inventoryLoans.read',
		scope: 'organizationItem',
		assignable: true,
	},
	// Deckt die Herausgabe ab. Wer sie hat, darf ausleihen, ohne den Katalog
	// selbst pflegen zu dürfen.
	{
		id: 'inventoryLoans.create',
		scope: 'organizationItem',
		assignable: true,
	},
	// Deckt auch das Dokumentieren der Rückgabe ab.
	{
		id: 'inventoryLoans.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'inventoryLoans.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'minutes.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'attendances.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'attendances.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'attendances.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'attendances.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'departments.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'departments.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'departments.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'departments.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'councils.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'councils.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'councils.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'councils.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courseTypes.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courseTypes.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courseTypes.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courseTypes.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'eventTypes.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'eventTypes.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'eventTypes.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'eventTypes.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'calendarTokens.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'calendarTokens.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'calendarTokens.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'calendarTokens.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courses.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courses.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courses.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'courses.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelRoles.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelRoles.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelRoles.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelRoles.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelSpecialAllocations.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelSpecialAllocations.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelSpecialAllocations.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelSpecialAllocations.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelCostTypes.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelCostTypes.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelCostTypes.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelCostTypes.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportModes.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportModes.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportModes.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportModes.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportReasons.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportReasons.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportReasons.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'travelTransportReasons.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'elections.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'elections.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'elections.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'elections.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionCommittees.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionCommittees.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionCommittees.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionCommittees.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionProposals.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionProposals.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionProposals.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'electionProposals.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'candidates.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'candidates.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'candidates.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'candidates.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'documentTypes.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'documentTypes.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'documentTypes.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'documentTypes.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'documents.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'documents.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'documents.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'documents.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'budgets.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'budgets.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'budgets.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'budgets.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'budgetPlans.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'budgetPlans.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'budgetPlans.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'budgetPlans.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'expenseAuthorizations.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'expenseAuthorizations.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'expenseAuthorizations.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'expenseAuthorizations.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'paymentOrders.read',
		scope: 'organizationItem',
		assignable: true,
	},
	// Outgoing invoices are only ever issued by a process and never changed
	// afterwards, so reading them is all there is to grant.
	{
		id: 'invoices.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'paymentOrders.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'paymentOrders.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'paymentOrders.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'longtermContracts.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'longtermContracts.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'longtermContracts.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'longtermContracts.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'representationAllowances.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'representationAllowances.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'representationAllowances.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'representationAllowances.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'bankAccounts.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'bankAccounts.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'bankAccounts.update',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'bankAccounts.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	// Zahlungen der Konten einer OE samt ihrer Zuordnungen und der
	// importierten Kontoauszüge lesen.
	{
		id: 'bankTransactions.read',
		scope: 'organizationItem',
		assignable: true,
	},
	// Kontoauszüge im Format camt.053 hochladen.
	{
		id: 'bankTransactions.create',
		scope: 'organizationItem',
		assignable: true,
	},
	// Zahlungen Haushaltstiteln oder der Rücklage eines Haushalts derselben OE
	// zuordnen und Zuordnungen ändern.
	{
		id: 'bankTransactions.update',
		scope: 'organizationItem',
		assignable: true,
	},
	// Einen importierten Kontoauszug zurücknehmen, solange keine seiner
	// Zahlungen zugeordnet ist.
	{
		id: 'bankTransactions.delete',
		scope: 'organizationItem',
		assignable: true,
	},
	// Die Summen je Haushaltstitel lesen (Soll, bewilligt, angeordnet, Ist, Rest),
	// ohne die einzelnen Zahlungen zu sehen.
	{
		id: 'budgetPlanActuals.read',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'workflows.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflows.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflows.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflows.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowAllowedInitiators.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowAllowedInitiators.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowAllowedInitiators.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowAllowedInitiators.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSteps.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSteps.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSteps.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSteps.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowMutations.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowMutations.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowMutations.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowMutations.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSignatures.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSignatures.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSignatures.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowSignatures.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'workflowProcesses.create',
		scope: 'organizationItem',
		assignable: true,
	},
	{
		id: 'workflowProcesses.update',
		scope: 'organizationItem',
		assignable: true,
	},
	// Kept apart from `workflowProcesses.update`, which lets someone act on the
	// steps of a process on behalf of an organization item. Correcting the data
	// a process carries is a different matter: it rewrites what was applied
	// for, so it is not granted along with the right to approve it.
	{
		id: 'workflowProcessMutations.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'announcements.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'announcements.create',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'announcements.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'announcements.delete',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'settings.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'settings.update',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'permissions.read',
		scope: 'global',
		assignable: true,
	},
	{
		id: 'roles.read',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'roles.create',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'roles.update',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'roles.delete',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'rolePermissions.read',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'rolePermissions.create',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'rolePermissions.delete',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'roleOccupants.read',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'roleOccupants.create',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'roleOccupants.update',
		scope: 'global',
		assignable: false,
	},
	{
		id: 'roleOccupants.delete',
		scope: 'global',
		assignable: false,
	},
] as const satisfies {
	id: string
	scope: 'global' | 'organizationItem'
	assignable: boolean
}[]

export type Permission = typeof availablePermissions[number]['id']
