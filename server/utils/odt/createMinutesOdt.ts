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
const logoHeight = 2.5

const paragraph = (style: string, content = '') =>
	`<text:p text:style-name="${style}">${content}</text:p>`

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

/** The style name of a table column, `A` for the first one. */
const columnName = (table: string, index: number) => `${table}.${String.fromCharCode(65 + index)}`

/** The widths of the columns of the tables, in centimetres; each adds up to the 17 cm of the page. */
const infoColumns = [ 4.5, 12.5 ]
const attendanceColumns = [ 12, 5 ]

/** A cell of a table: its text, optionally with a note in smaller type below it. */
type TableCell = string | { text: string, note: string | null }

/**
 * Builds a table, e.g. of labels and their values.
 *
 * @param name - The name of the table, used for its automatic styles
 * @param columns - The number of columns
 * @param header - The header row, if the table has one
 * @param rows - The rows of the table
 * @returns The XML of the table
 */
function table(name: string, columns: number, header: string[] | null, rows: TableCell[][]) {
	const row = (cells: TableCell[], cellStyle: string, paragraphStyle: string) =>
		'<table:table-row>' +
		cells.map((cell) => {
			const { text, note } = typeof cell === 'string' ? { text: cell, note: null } : cell
			return `<table:table-cell table:style-name="${cellStyle}" office:value-type="string">` +
				paragraph(paragraphStyle, escapeXml(text)) +
				(note ? paragraph('Table_20_Note', escapeXml(note)) : '') +
				'</table:table-cell>'
		}).join('') +
		'</table:table-row>'

	return `<table:table table:name="${name}" table:style-name="${name}">` +
		Array.from({ length: columns }, (_, index) =>
			`<table:table-column table:style-name="${columnName(name, index)}"/>`,
		).join('') +
		(header
			? '<table:table-header-rows>' +
				row(header, 'HeaderCell', 'Table_20_Heading') +
				'</table:table-header-rows>'
			: '') +
		rows.map((cells) => row(cells, 'BodyCell', 'Table_20_Contents')).join('') +
		'</table:table>'
}

/**
 * Builds the attendance list: one table per group of participants, then the
 * guests. A person who belongs to several groups is only listed in the first.
 * Below the name of every member stand the comments of their memberships in
 * smaller type, e.g. their role. Members without a recorded status get an empty cell to fill in.
 *
 * @param document - The minutes
 * @returns The XML of the attendance list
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
			participant.status ? attendanceStatusLabels[participant.status] : '',
		])

	return paragraph('Minutes_20_Section', 'Anwesenheitsliste') +
		groups.map((group, index) =>
			paragraph('Minutes_20_Group', escapeXml(group.name)) +
			table(
				`Attendance${index + 1}`,
				attendanceColumns.length,
				header,
				statusRows(group.participants),
			),
		).join('') +
		paragraph('Minutes_20_Group', 'Gäste') +
		table(
			'AttendanceGuests',
			attendanceColumns.length,
			header,
			document.guests.length
				? statusRows(document.guests)
				: Array.from({ length: 3 }, () => attendanceColumns.map(() => '')),
		)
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

const styles = '<?xml version="1.0" encoding="UTF-8"?>' +
	`<office:document-styles ${odtNamespaces} office:version="1.3">` +
	'<office:font-face-decls>' +
	'<style:font-face style:name="Open Sans" svg:font-family="\'Open Sans\'" style:font-family-generic="swiss"/>' +
	'</office:font-face-decls>' +
	'<office:styles>' +
	'<style:default-style style:family="paragraph">' +
	'<style:paragraph-properties fo:hyphenation-ladder-count="no-limit" style:writing-mode="lr-tb"/>' +
	'<style:text-properties style:font-name="Open Sans" fo:font-size="11pt" fo:language="de" fo:country="DE" ' +
	'fo:hyphenate="false"/>' +
	'</style:default-style>' +
	'<style:default-style style:family="table-cell">' +
	'<style:table-cell-properties fo:padding="0.1cm"/>' +
	'</style:default-style>' +
	'<style:style style:name="Standard" style:family="paragraph" style:class="text"/>' +
	'<style:style style:name="Text_20_body" style:display-name="Text body" style:family="paragraph" ' +
	'style:parent-style-name="Standard" style:class="text">' +
	'<style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.25cm" fo:line-height="115%"/>' +
	'</style:style>' +
	'<style:style style:name="Title" style:family="paragraph" style:parent-style-name="Standard" ' +
	'style:next-style-name="Subtitle" style:class="chapter">' +
	'<style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.2cm"/>' +
	'<style:text-properties fo:font-size="26pt" fo:font-weight="bold"/>' +
	'</style:style>' +
	'<style:style style:name="Subtitle" style:family="paragraph" style:parent-style-name="Standard" ' +
	'style:next-style-name="Text_20_body" style:class="chapter">' +
	'<style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.6cm"/>' +
	'<style:text-properties fo:font-size="16pt"/>' +
	'</style:style>' +
	'<style:style style:name="Heading" style:family="paragraph" style:parent-style-name="Standard" ' +
	'style:next-style-name="Text_20_body" style:class="text">' +
	'<style:paragraph-properties fo:margin-top="0.5cm" fo:margin-bottom="0.2cm" fo:keep-with-next="always"/>' +
	'<style:text-properties fo:font-weight="bold"/>' +
	'</style:style>' +
	'<style:style style:name="Heading_20_1" style:display-name="Heading 1" style:family="paragraph" ' +
	'style:parent-style-name="Heading" style:next-style-name="Text_20_body" style:default-outline-level="1" ' +
	'style:class="text">' +
	'<style:text-properties fo:font-size="16pt"/>' +
	'</style:style>' +
	'<style:style style:name="Heading_20_2" style:display-name="Heading 2" style:family="paragraph" ' +
	'style:parent-style-name="Heading" style:next-style-name="Text_20_body" style:default-outline-level="2" ' +
	'style:class="text">' +
	'<style:text-properties fo:font-size="13pt"/>' +
	'</style:style>' +
	'<style:style style:name="Heading_20_3" style:display-name="Heading 3" style:family="paragraph" ' +
	'style:parent-style-name="Heading" style:next-style-name="Text_20_body" style:default-outline-level="3" ' +
	'style:class="text">' +
	'<style:text-properties fo:font-size="12pt"/>' +
	'</style:style>' +
	'<style:style style:name="Minutes_20_Section" style:display-name="Protokollabschnitt" ' +
	'style:family="paragraph" style:parent-style-name="Heading" style:next-style-name="Text_20_body" ' +
	'style:class="text">' +
	'<style:paragraph-properties fo:margin-top="0.8cm"/>' +
	'<style:text-properties fo:font-size="18pt"/>' +
	'</style:style>' +
	'<style:style style:name="Minutes_20_Group" style:display-name="Protokollgruppe" style:family="paragraph" ' +
	'style:parent-style-name="Heading" style:next-style-name="Text_20_body" style:class="text">' +
	'<style:paragraph-properties fo:margin-top="0.4cm"/>' +
	'<style:text-properties fo:font-size="12pt"/>' +
	'</style:style>' +
	'<style:style style:name="Contents_20_Heading" style:display-name="Contents Heading" ' +
	'style:family="paragraph" style:parent-style-name="Minutes_20_Section" style:class="index"/>' +
	Array.from({ length: maxHeadingLevel }, (_, index) =>
		`<style:style style:name="Contents_20_${index + 1}" style:display-name="Contents ${index + 1}" ` +
		'style:family="paragraph" style:parent-style-name="Standard" style:class="index">' +
		`<style:paragraph-properties fo:margin-left="${index * 0.5}cm" fo:margin-bottom="0.15cm">` +
		'<style:tab-stops>' +
		'<style:tab-stop style:position="17cm" style:type="right" style:leader-style="dotted" ' +
		'style:leader-text="."/>' +
		'</style:tab-stops>' +
		'</style:paragraph-properties>' +
		'</style:style>',
	).join('') +
	'<style:style style:name="Table_20_Contents" style:display-name="Table Contents" style:family="paragraph" ' +
	'style:parent-style-name="Standard" style:class="extra"/>' +
	'<style:style style:name="Table_20_Heading" style:display-name="Table Heading" style:family="paragraph" ' +
	'style:parent-style-name="Table_20_Contents" style:class="extra">' +
	'<style:text-properties fo:font-weight="bold"/>' +
	'</style:style>' +
	'<style:style style:name="Table_20_Note" style:display-name="Table Note" style:family="paragraph" ' +
	'style:parent-style-name="Table_20_Contents" style:class="extra">' +
	'<style:paragraph-properties fo:margin-top="0.05cm"/>' +
	'<style:text-properties fo:font-size="8.5pt" fo:color="#555555"/>' +
	'</style:style>' +
	'<style:style style:name="Footer" style:family="paragraph" style:parent-style-name="Standard" ' +
	'style:class="extra">' +
	'<style:paragraph-properties fo:text-align="center"/>' +
	'<style:text-properties fo:font-size="9pt"/>' +
	'</style:style>' +
	'<style:style style:name="Strong_20_Emphasis" style:display-name="Strong Emphasis" style:family="text">' +
	'<style:text-properties fo:font-weight="bold"/>' +
	'</style:style>' +
	'<style:style style:name="Index_20_Link" style:display-name="Index Link" style:family="text"/>' +
	'</office:styles>' +
	'<office:automatic-styles>' +
	'<style:page-layout style:name="PageLayout">' +
	'<style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" ' +
	'style:print-orientation="portrait" fo:margin-top="2cm" fo:margin-bottom="1.5cm" fo:margin-left="2cm" ' +
	'fo:margin-right="2cm"/>' +
	'<style:footer-style><style:header-footer-properties fo:min-height="0.5cm" fo:margin-top="0.4cm"/>' +
	'</style:footer-style>' +
	'</style:page-layout>' +
	'</office:automatic-styles>' +
	'<office:master-styles>' +
	'<style:master-page style:name="Standard" style:page-layout-name="PageLayout">' +
	'<style:footer>' +
	paragraph('Footer', '<text:page-number text:select-page="current">1</text:page-number>') +
	'</style:footer>' +
	'</style:master-page>' +
	'</office:master-styles>' +
	'</office:document-styles>'

/**
 * Builds the draft of the minutes of a session as an ODT file: the date and
 * time, the attendance list, the agenda as table of contents and a heading for
 * every agenda item to write the minutes under.
 *
 * @param document - The data of the session
 * @returns The content of the ODT file
 */
export function createMinutesOdt(document: MinutesDocument): Buffer {
	const sessionTitle = `${document.organizationItem.code}-Sitzung ${document.qualifiedNumber}`
	const agenda = flattenAgenda(document.agenda)

	const logo = document.logo
		? (() => {
			const size = pngSize(document.logo)
			const width = size.width / size.height * logoHeight
			return paragraph(
				'LogoParagraph',
				'<draw:frame draw:style-name="LogoFrame" draw:name="Logo" text:anchor-type="as-char" ' +
				`svg:width="${width.toFixed(3)}cm" svg:height="${logoHeight}cm" draw:z-index="0">` +
				'<draw:image xlink:href="Pictures/logo.png" xlink:type="simple" xlink:show="embed" ' +
				'xlink:actuate="onLoad"/>' +
				'</draw:frame>',
			)
		})()
		: ''

	const location = [ document.location, document.onlineLocation ].filter(Boolean).join(' / ')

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
		'<style:style style:name="HeaderCell" style:family="table-cell">' +
		'<style:table-cell-properties fo:padding="0.1cm" fo:border-bottom="1pt solid #000000" ' +
		'fo:border-top="none" fo:border-left="none" fo:border-right="none"/>' +
		'</style:style>' +
		'<style:style style:name="BodyCell" style:family="table-cell">' +
		'<style:table-cell-properties fo:padding="0.1cm" fo:border-bottom="0.5pt solid #b0b0b0" ' +
		'fo:border-top="none" fo:border-left="none" fo:border-right="none"/>' +
		'</style:style>' +
		[
			{ name: 'Info', widths: infoColumns },
			...[ ...document.groups.map((_, index) => `Attendance${index + 1}`), 'AttendanceGuests' ]
				.map((name) => ({ name, widths: attendanceColumns })),
		].map(({ name, widths }) =>
			`<style:style style:name="${name}" style:family="table">` +
			'<style:table-properties style:width="17cm" table:align="left" fo:margin-bottom="0.3cm"/>' +
			'</style:style>' +
			widths.map((width, index) =>
				`<style:style style:name="${columnName(name, index)}" style:family="table-column">` +
				`<style:table-column-properties style:column-width="${width}cm"/>` +
				'</style:style>',
			).join(''),
		).join('') +
		'</office:automatic-styles>' +
		'<office:body>' +
		'<office:text>' +
		logo +
		paragraph('Title', 'Protokoll') +
		paragraph('Subtitle', escapeXml(`${document.organizationItem.name} – ${sessionTitle}`)) +
		table('Info', infoColumns.length, null, [
			[ 'Datum', formatDate(document.startDate ?? document.plannedDate) ],
			[ 'Beginn', formatTime(document.startDate ?? document.plannedDate) ],
			[ 'Ende', formatTime(document.endDate) ],
			[ 'Ort', location ],
			[ 'Sitzungsleitung', '' ],
			[ 'Protokoll', '' ],
		]) +
		attendanceList(document) +
		tableOfContents(agenda) +
		agendaHeadings(agenda) +
		'</office:text>' +
		'</office:body>' +
		'</office:document-content>'

	return createOdtPackage({
		title: `Protokoll ${sessionTitle}`,
		content,
		styles,
		pictures: document.logo
			? { 'logo.png': { data: document.logo, mediaType: 'image/png' } }
			: {},
	})
}
