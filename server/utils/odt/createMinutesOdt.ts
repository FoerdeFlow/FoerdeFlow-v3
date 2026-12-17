import type { OpenslidesAgendaItem } from '../openslides/getOpenslidesAgenda'

type AttendanceStatus = 'present' | 'absent' | 'excused' | 'late'

const attendanceStatusLabels: Record<AttendanceStatus, string> = {
	present: 'anwesend',
	excused: 'entschuldigt',
	absent: 'fehlt',
	late: 'verspätet',
}

interface MinutesParticipant {
	name: string
	/** The comments of the memberships, e.g. the role the person holds */
	comment: string | null
	status: AttendanceStatus | null
}

/** Everything a draft of the minutes of a session is made of. */
export interface MinutesDocument {
	organizationItem: {
		code: string
		name: string
	}
	qualifiedNumber: string
	plannedDate: Date
	startDate: Date | null
	endDate: Date | null
	location: string
	onlineLocation: string | null
	groups: {
		name: string
		participants: MinutesParticipant[]
	}[]
	guests: MinutesParticipant[]
	agenda: OpenslidesAgendaItem[]
	/** The logo of the organization item as PNG */
	logo: Buffer | null
}

/** The deepest heading level a sub-item of the agenda is given. */
const maxHeadingLevel = 3

/** The height of the logo in the upper right corner, in centimetres. */
const logoHeight = 2.2

const paragraph = (style: string, content = '') =>
	`<text:p text:style-name="${style}">${content}</text:p>`

const span = (style: string, content: string) =>
	`<text:span text:style-name="${style}">${content}</text:span>`

/**
 * Reads the size of a PNG image from its header.
 *
 * @param data - The content of the PNG file
 * @returns The width and height in pixels
 */
function pngSize(data: Buffer) {
	return {
		width: data.readUInt32BE(16),
		height: data.readUInt32BE(20),
	}
}

/**
 * Writes the label of an agenda item as it appears in the headings and the
 * table of contents.
 *
 * @param item - The agenda item
 * @returns The label, e.g. `TOP 3 Haushalt`
 */
function agendaItemLabel(item: OpenslidesAgendaItem) {
	return [ item.number, item.title ].filter(Boolean).join(' ')
}

/**
 * Lists the agenda items in the order they appear, each with its depth.
 *
 * @param items - The items of one level of the agenda
 * @param depth - The depth of that level, starting with 1
 * @returns The items with their depth
 */
function flattenAgenda(
	items: OpenslidesAgendaItem[],
	depth = 1,
): { item: OpenslidesAgendaItem, depth: number }[] {
	return items.flatMap((item) => [
		{ item, depth: Math.min(depth, maxHeadingLevel) },
		...flattenAgenda(item.children, depth + 1),
	])
}

const bookmarkName = (item: OpenslidesAgendaItem) => `__RefHeading___Toc_${item.id}`

/** A table, with the widths of its columns in centimetres adding up to the text width. */
interface TableDefinition {
	name: string
	widths: number[]
}

/** A cell of a table: its text, optionally with a note in smaller type below it. */
type TableCell = string | {
	text: string
	note?: string | null
	/** The automatic text style the text is set in, e.g. the colour of a status */
	textStyle?: string | null
}

/** The style name of a table column, `A` for the first one. */
const columnName = (table: string, index: number) => `${table}.${String.fromCharCode(65 + index)}`

const titleBlockTable: TableDefinition = { name: 'TitleBlock', widths: [ 12.5, 4.5 ] }
const infoTable: TableDefinition = { name: 'Info', widths: [ 2.2, 6, 3.2, 5.6 ] }
const attendanceWidths = [ 12, 5 ]

/**
 * Builds a table.
 *
 * @param definition - The name and the column widths of the table
 * @param header - The header row, if the table has one
 * @param rows - The rows of the table
 * @param cellStyles - The cell style of each column, `BodyCell` if not given
 * @returns The XML of the table
 */
function table(
	definition: TableDefinition,
	header: string[] | null,
	rows: TableCell[][],
	cellStyles: string[] = [],
) {
	const row = (cells: TableCell[], heading: boolean) =>
		'<table:table-row>' +
		cells.map((cell, index) => {
			const { text, note = null, textStyle = null } = typeof cell === 'string' ? { text: cell } : cell
			const cellStyle = heading ? 'HeaderCell' : cellStyles[index] ?? 'BodyCell'
			const paragraphStyle = heading
				? 'Table_20_Heading'
				: cellStyle === 'LabelCell' ? 'Table_20_Label' : 'Table_20_Contents'
			return `<table:table-cell table:style-name="${cellStyle}" office:value-type="string">` +
				paragraph(
					paragraphStyle,
					textStyle ? span(textStyle, escapeXml(text)) : escapeXml(text),
				) +
				(note ? paragraph('Table_20_Note', escapeXml(note)) : '') +
				'</table:table-cell>'
		}).join('') +
		'</table:table-row>'

	return `<table:table table:name="${definition.name}" table:style-name="${definition.name}">` +
		definition.widths.map((_, index) =>
			`<table:table-column table:style-name="${columnName(definition.name, index)}"/>`,
		).join('') +
		(header ? `<table:table-header-rows>${row(header, true)}</table:table-header-rows>` : '') +
		rows.map((cells) => row(cells, false)).join('') +
		'</table:table>'
}

/**
 * Builds the automatic styles of a table and its columns.
 *
 * @param definition - The name and the column widths of the table
 * @param extra - Further attributes of the table style, e.g. the master page
 * @returns The XML of the styles
 */
function tableStyles(definition: TableDefinition, extra = '') {
	return `<style:style style:name="${definition.name}" style:family="table"${extra}>` +
		`<style:table-properties style:width="${minutesTextWidth}cm" table:align="left" ` +
		'fo:margin-bottom="0.2cm"/>' +
		'</style:style>' +
		definition.widths.map((width, index) =>
			`<style:style style:name="${columnName(definition.name, index)}" style:family="table-column">` +
			`<style:table-column-properties style:column-width="${width}cm"/>` +
			'</style:style>',
		).join('')
}

/**
 * Builds the automatic styles of a table cell.
 *
 * @param name - The name of the style
 * @param properties - The cell properties as XML attributes
 * @returns The XML of the style
 */
function cellStyle(name: string, properties: string) {
	return `<style:style style:name="${name}" style:family="table-cell">` +
		`<style:table-cell-properties ${properties}/>` +
		'</style:style>'
}

/**
 * Builds the automatic styles of a text span.
 *
 * @param name - The name of the style
 * @param properties - The text properties as XML attributes
 * @returns The XML of the style
 */
function textStyle(name: string, properties: string) {
	return `<style:style style:name="${name}" style:family="text">` +
		`<style:text-properties ${properties}/>` +
		'</style:style>'
}

/**
 * Builds the attendance list: one table per group of participants, then the
 * guests. A person who belongs to several groups is only listed in the first.
 * Below the name of every member stand the comments of their memberships in
 * smaller type, e.g. their role. Members without a recorded status get an
 * empty cell to fill in.
 *
 * @param document - The minutes
 * @returns The XML of the attendance list and the tables it uses
 */
function attendanceList(document: MinutesDocument) {
	const listed = new Set<string>()
	const groups = document.groups
		.map((group) => ({
			name: group.name,
			participants: group.participants.filter((participant) => {
				if(listed.has(participant.name)) return false
				listed.add(participant.name)
				return true
			}),
		}))
		.filter((group) => group.participants.length)

	const header = [ 'Name', 'Status' ]
	const statusRows = (participants: MinutesParticipant[]) => participants
		.map((participant) => [
			{ text: participant.name, note: participant.comment },
			participant.status
				? {
					text: attendanceStatusLabels[participant.status],
					textStyle: `Status_${participant.status}`,
				}
				: '',
		])
	const groupHeading = (name: string, count: number | null) =>
		paragraph('Minutes_20_Group', escapeXml(name) + (count ? span('GroupCount', ` · ${count}`) : ''))

	const groupTables = groups.map((_, index) => ({ name: `Attendance${index + 1}`, widths: attendanceWidths }))
	const guestTable = { name: 'AttendanceGuests', widths: attendanceWidths }

	return {
		tables: [ ...groupTables, guestTable ],
		xml: paragraph('Minutes_20_Section', 'Anwesenheitsliste') +
			groups.map((group, index) =>
				groupHeading(group.name, group.participants.length) +
				table(groupTables[index] ?? guestTable, header, statusRows(group.participants)),
			).join('') +
			groupHeading('Gäste', document.guests.length || null) +
			table(
				guestTable,
				header,
				document.guests.length
					? statusRows(document.guests)
					: Array.from({ length: 3 }, () => [ '', '' ]),
			),
	}
}

/**
 * Builds the agenda as a table of contents over the headings of the agenda
 * items. The entries are filled in already, so the agenda reads right even
 * before the index is updated; updating it adds the page numbers.
 *
 * @param agenda - The agenda items with their depth
 * @returns The XML of the table of contents
 */
function tableOfContents(agenda: { item: OpenslidesAgendaItem, depth: number }[]) {
	const entryTemplate = (level: number) =>
		`<text:table-of-content-entry-template text:outline-level="${level}" ` +
		`text:style-name="Contents_20_${level}">` +
		'<text:index-entry-link-start text:style-name="Index_20_Link"/>' +
		'<text:index-entry-text/>' +
		'<text:index-entry-tab-stop style:type="right" style:leader-char="."/>' +
		'<text:index-entry-page-number/>' +
		'<text:index-entry-link-end/>' +
		'</text:table-of-content-entry-template>'

	const entries = agenda.length
		? agenda.map(({ item, depth }) =>
			paragraph(
				`Contents_20_${depth}`,
				`<text:a xlink:type="simple" xlink:href="#${bookmarkName(item)}" ` +
				'text:style-name="Index_20_Link" text:visited-style-name="Index_20_Link">' +
				escapeXml(agendaItemLabel(item)) +
				'</text:a>',
			),
		).join('')
		: paragraph('Contents_20_1', 'In OpenSlides ist keine Tagesordnung hinterlegt.')

	return '<text:table-of-content text:style-name="TocSection" text:protected="true" text:name="Tagesordnung">' +
		`<text:table-of-content-source text:outline-level="${maxHeadingLevel}" text:use-index-marks="false">` +
		'<text:index-title-template text:style-name="Contents_20_Heading">' +
		'Tagesordnung' +
		'</text:index-title-template>' +
		Array.from({ length: maxHeadingLevel }, (_, index) => entryTemplate(index + 1)).join('') +
		'</text:table-of-content-source>' +
		'<text:index-body>' +
		'<text:index-title text:style-name="TocSection" text:name="Tagesordnung_Head">' +
		paragraph('Contents_20_Heading', 'Tagesordnung') +
		'</text:index-title>' +
		entries +
		'</text:index-body>' +
		'</text:table-of-content>'
}

/**
 * Builds a heading for every agenda item, each followed by an empty paragraph
 * to write the minutes of that item into.
 *
 * @param agenda - The agenda items with their depth
 * @returns The XML of the headings
 */
function agendaHeadings(agenda: { item: OpenslidesAgendaItem, depth: number }[]) {
	return agenda.map(({ item, depth }) =>
		`<text:h text:style-name="Heading_20_${depth}" text:outline-level="${depth}">` +
		`<text:bookmark-start text:name="${bookmarkName(item)}"/>` +
		escapeXml(agendaItemLabel(item)) +
		`<text:bookmark-end text:name="${bookmarkName(item)}"/>` +
		'</text:h>' +
		paragraph('Text_20_body'),
	).join('')
}

/**
 * Builds the title block: the kind of document, the session and the
 * organization item on the left, the logo on the right, set off from the rest
 * by a line in the accent colour.
 *
 * @param document - The minutes
 * @param sessionTitle - The title of the session, e.g. `StuPa-Sitzung 2627-05`
 * @returns The XML of the title block
 */
function titleBlock(document: MinutesDocument, sessionTitle: string) {
	const logo = document.logo
		? (() => {
			const size = pngSize(document.logo)
			const width = size.width / size.height * logoHeight
			return '<draw:frame draw:style-name="LogoFrame" draw:name="Logo" text:anchor-type="as-char" ' +
				`svg:width="${width.toFixed(3)}cm" svg:height="${logoHeight}cm" draw:z-index="0">` +
				'<draw:image xlink:href="Pictures/logo.png" xlink:type="simple" xlink:show="embed" ' +
				'xlink:actuate="onLoad"/>' +
				'</draw:frame>'
		})()
		: ''

	return `<table:table table:name="${titleBlockTable.name}" table:style-name="${titleBlockTable.name}">` +
		titleBlockTable.widths.map((_, index) =>
			`<table:table-column table:style-name="${columnName(titleBlockTable.name, index)}"/>`,
		).join('') +
		'<table:table-row>' +
		'<table:table-cell table:style-name="TitleCell" office:value-type="string">' +
		paragraph('Minutes_20_Preline', 'Protokoll') +
		paragraph('Title', escapeXml(sessionTitle)) +
		paragraph('Subtitle', escapeXml(document.organizationItem.name)) +
		'</table:table-cell>' +
		'<table:table-cell table:style-name="TitleCell" office:value-type="string">' +
		paragraph('LogoParagraph', logo) +
		'</table:table-cell>' +
		'</table:table-row>' +
		'</table:table>'
}

/**
 * Builds the draft of the minutes of a session as an ODT file: the date and
 * time, the attendance list, the agenda as table of contents and a heading for
 * every agenda item to write the minutes under.
 *
 * @param document - The data of the session
 * @returns The content of the ODT file
 */
export function createMinutesOdt(document: MinutesDocument): Buffer {
	const c = minutesColors
	const sessionTitle = `${document.organizationItem.code}-Sitzung ${document.qualifiedNumber}`
	const date = document.startDate ?? document.plannedDate
	const agenda = flattenAgenda(document.agenda)
	const attendance = attendanceList(document)

	const location = [ document.location, document.onlineLocation ].filter(Boolean).join(' / ')
	const cellPadding = 'fo:padding-top="0.12cm" fo:padding-bottom="0.12cm" fo:padding-left="0.2cm" ' +
		'fo:padding-right="0.2cm"'
	const noBorders = 'fo:border-top="none" fo:border-left="none" fo:border-right="none"'

	const content = '<?xml version="1.0" encoding="UTF-8"?>' +
		`<office:document-content ${odtNamespaces} office:version="1.3">` +
		'<office:automatic-styles>' +
		'<style:style style:name="LogoParagraph" style:family="paragraph" style:parent-style-name="Standard">' +
		'<style:paragraph-properties fo:text-align="end"/>' +
		'</style:style>' +
		'<style:style style:name="LogoFrame" style:family="graphic">' +
		'<style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline" fo:border="none"/>' +
		'</style:style>' +
		'<style:style style:name="TocSection" style:family="section">' +
		'<style:section-properties style:editable="false"/>' +
		'</style:style>' +
		// The title block starts the document on the first page, which has no
		// running header of its own.
		tableStyles(titleBlockTable, ' style:master-page-name="First_20_Page"') +
		tableStyles(infoTable) +
		attendance.tables.map((definition) => tableStyles(definition)).join('') +
		cellStyle('TitleCell', 'style:vertical-align="bottom" fo:padding-top="0cm" fo:padding-left="0cm" ' +
			'fo:padding-right="0cm" fo:padding-bottom="0.35cm" ' +
			`fo:border-bottom="1.5pt solid ${c.accent}" ${noBorders}`) +
		cellStyle('HeaderCell', `${cellPadding} fo:background-color="${c.accentSoft}" fo:border="none"`) +
		cellStyle('BodyCell', `${cellPadding} style:vertical-align="top" ` +
			`fo:border-bottom="0.5pt solid ${c.rule}" ${noBorders}`) +
		cellStyle('LabelCell', `${cellPadding} style:vertical-align="top" ` +
			`fo:background-color="${c.labelFill}" fo:border-bottom="0.5pt solid ${c.rule}" ${noBorders}`) +
		textStyle('GroupCount', `fo:color="${c.muted}" fo:font-weight="normal"`) +
		(Object.keys(attendanceStatusLabels) as AttendanceStatus[]).map((status) =>
			textStyle(`Status_${status}`, `fo:color="${c[status]}" fo:font-weight="bold"`),
		).join('') +
		'</office:automatic-styles>' +
		'<office:body>' +
		'<office:text>' +
		titleBlock(document, sessionTitle) +
		paragraph('Standard') +
		table(infoTable, null, [
			[ 'Datum', formatDate(date), 'Ort', location ],
			[ 'Beginn', formatTime(date), 'Sitzungsleitung', '' ],
			[ 'Ende', formatTime(document.endDate), 'Protokoll', '' ],
		], [ 'LabelCell', 'BodyCell', 'LabelCell', 'BodyCell' ]) +
		attendance.xml +
		tableOfContents(agenda) +
		agendaHeadings(agenda) +
		'</office:text>' +
		'</office:body>' +
		'</office:document-content>'

	return createOdtPackage({
		title: `Protokoll ${sessionTitle}`,
		content,
		styles: createMinutesOdtStyles({
			left: `${sessionTitle} · Protokoll`,
			right: formatDate(date, 'compact'),
		}),
		pictures: document.logo
			? { 'logo.png': { data: document.logo, mediaType: 'image/png' } }
			: {},
	})
}
