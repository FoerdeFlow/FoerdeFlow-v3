import type { InvoiceProcessMutation } from '~~/server/types/expandedProcessMutations'

export function titleEncodeInvoice(entry: InvoiceProcessMutation) {
	const prefix = entry.organizationItem ? `${entry.organizationItem.code} - ` : ''
	return `${prefix}Rechnung an ${entry.buyerName}: ${entry.title}`
}
