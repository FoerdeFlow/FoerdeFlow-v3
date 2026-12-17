/** The colours of the minutes, kept muted so the document prints well in black and white too. */
export const minutesColors = {
	ink: '#1f2937',
	muted: '#6b7280',
	accent: '#1d4e89',
	accentSoft: '#e8eef7',
	rule: '#d6dce5',
	labelFill: '#f3f5f8',
	present: '#1e7b3a',
	late: '#a15c00',
	excused: '#4b5563',
	absent: '#b42318',
}

/** The width of the text area of the page, in centimetres. */
export const minutesTextWidth = 17

const c = minutesColors

/**
 * Builds a named paragraph style.
 *
 * @param name - The internal name, with spaces written as `_20_`
 * @param options - The display name, parent and next style, outline level and class
 * @param properties - The paragraph and text properties as XML attributes
 * @returns The XML of the style
 */
function paragraphStyle(
	name: string,
	options: {
		display?: string
		parent?: string
		next?: string
		outlineLevel?: number
		className?: string
	},
	properties: {
		paragraph?: string
		tabStops?: string
		text?: string
	} = {},
) {
	return `<style:style style:name="${name}" style:family="paragraph"` +
		(options.display ? ` style:display-name="${options.display}"` : '') +
		(options.parent ? ` style:parent-style-name="${options.parent}"` : '') +
		(options.next ? ` style:next-style-name="${options.next}"` : '') +
		(options.outlineLevel ? ` style:default-outline-level="${options.outlineLevel}"` : '') +
		` style:class="${options.className ?? 'text'}">` +
		(properties.paragraph || properties.tabStops
			? `<style:paragraph-properties ${properties.paragraph ?? ''}>` +
				(properties.tabStops
					? `<style:tab-stops>${properties.tabStops}</style:tab-stops>`
					: '') +
				'</style:paragraph-properties>'
			: '') +
		(properties.text ? `<style:text-properties ${properties.text}/>` : '') +
		'</style:style>'
}

const rightTabStop = (leader = false) =>
	`<style:tab-stop style:position="${minutesTextWidth}cm" style:type="right"` +
	(leader ? ` style:leader-style="dotted" style:leader-text="." style:leader-color="${c.rule}"` : '') +
	'/>'

/**
 * Builds the `styles.xml` of the minutes: the named styles to write the
 * minutes with, and the pages. The first page carries the title block, every
 * further page a running header with the session and the date.
 *
 * @param runningHeader - The texts at the left and the right of the running
 * header, e.g. the session and the date
 * @returns The XML of the styles
 */
export function createMinutesOdtStyles(runningHeader: { left: string, right: string }) {
	const footer = '<style:footer>' +
		'<text:p text:style-name="Footer">Seite ' +
		'<text:page-number text:select-page="current">1</text:page-number> von ' +
		'<text:page-count>1</text:page-count>' +
		'</text:p>' +
		'</style:footer>'

	const pageLayout = (name: string, withHeader: boolean) =>
		`<style:page-layout style:name="${name}">` +
		'<style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" ' +
		'style:print-orientation="portrait" fo:margin-top="1.5cm" fo:margin-bottom="1.2cm" ' +
		'fo:margin-left="2cm" fo:margin-right="2cm"/>' +
		(withHeader
			? '<style:header-style><style:header-footer-properties fo:min-height="0.6cm" ' +
				'fo:margin-bottom="0.5cm"/></style:header-style>'
			: '') +
		'<style:footer-style><style:header-footer-properties fo:min-height="0.5cm" fo:margin-top="0.5cm"/>' +
		'</style:footer-style>' +
		'</style:page-layout>'

	return '<?xml version="1.0" encoding="UTF-8"?>' +
		`<office:document-styles ${odtNamespaces} office:version="1.3">` +
		'<office:font-face-decls>' +
		'<style:font-face style:name="Open Sans" svg:font-family="\'Open Sans\'" ' +
		'style:font-family-generic="swiss" style:font-pitch="variable"/>' +
		'</office:font-face-decls>' +
		'<office:styles>' +
		'<style:default-style style:family="paragraph">' +
		'<style:paragraph-properties fo:hyphenation-ladder-count="no-limit" style:writing-mode="lr-tb"/>' +
		'<style:text-properties style:font-name="Open Sans" fo:font-size="10.5pt" ' +
		`fo:color="${c.ink}" fo:language="de" fo:country="DE" fo:hyphenate="false"/>` +
		'</style:default-style>' +
		'<style:default-style style:family="table-cell">' +
		'<style:table-cell-properties fo:padding="0.1cm"/>' +
		'</style:default-style>' +
		paragraphStyle('Standard', {}) +
		paragraphStyle('Text_20_body', { display: 'Text body', parent: 'Standard' }, {
			paragraph: 'fo:margin-top="0cm" fo:margin-bottom="0.25cm" fo:line-height="135%"',
		}) +

		// The title block
		paragraphStyle('Minutes_20_Preline', {
			display: 'Protokoll-Vorzeile',
			parent: 'Standard',
			next: 'Title',
			className: 'chapter',
		}, {
			paragraph: 'fo:margin-bottom="0.1cm"',
			text: `fo:font-size="9.5pt" fo:font-weight="bold" fo:color="${c.accent}" ` +
				'fo:text-transform="uppercase" fo:letter-spacing="0.06cm"',
		}) +
		paragraphStyle('Title', { parent: 'Standard', next: 'Subtitle', className: 'chapter' }, {
			paragraph: 'fo:margin-bottom="0.1cm" fo:line-height="110%"',
			text: 'fo:font-size="24pt" fo:font-weight="bold"',
		}) +
		paragraphStyle('Subtitle', { parent: 'Standard', next: 'Text_20_body', className: 'chapter' }, {
			text: `fo:font-size="12.5pt" fo:color="${c.muted}"`,
		}) +

		// Headings: the sections of the draft, the groups of the attendance list
		// and the agenda items, of which only the last are in the outline.
		paragraphStyle('Heading', { parent: 'Standard', next: 'Text_20_body' }, {
			paragraph: 'fo:margin-top="0.6cm" fo:margin-bottom="0.2cm" fo:keep-with-next="always"',
			text: 'fo:font-weight="bold"',
		}) +
		paragraphStyle('Heading_20_1', {
			display: 'Heading 1',
			parent: 'Heading',
			next: 'Text_20_body',
			outlineLevel: 1,
		}, {
			paragraph: 'fo:margin-top="0.8cm" fo:margin-bottom="0.25cm" fo:padding-bottom="0.08cm" ' +
				`fo:border-bottom="0.5pt solid ${c.rule}"`,
			text: `fo:font-size="14pt" fo:color="${c.accent}"`,
		}) +
		paragraphStyle('Heading_20_2', {
			display: 'Heading 2',
			parent: 'Heading',
			next: 'Text_20_body',
			outlineLevel: 2,
		}, {
			paragraph: 'fo:margin-top="0.5cm"',
			text: 'fo:font-size="12pt"',
		}) +
		paragraphStyle('Heading_20_3', {
			display: 'Heading 3',
			parent: 'Heading',
			next: 'Text_20_body',
			outlineLevel: 3,
		}, {
			paragraph: 'fo:margin-top="0.4cm"',
			text: `fo:font-size="11pt" fo:color="${c.muted}"`,
		}) +
		paragraphStyle('Minutes_20_Section', {
			display: 'Protokollabschnitt',
			parent: 'Heading',
			next: 'Text_20_body',
		}, {
			paragraph: 'fo:margin-top="0.9cm" fo:margin-bottom="0.3cm" fo:padding-bottom="0.1cm" ' +
				`fo:border-bottom="0.75pt solid ${c.rule}"`,
			text: `fo:font-size="15pt" fo:color="${c.accent}"`,
		}) +
		paragraphStyle('Minutes_20_Group', {
			display: 'Protokollgruppe',
			parent: 'Heading',
			next: 'Text_20_body',
		}, {
			paragraph: 'fo:margin-top="0.45cm" fo:margin-bottom="0.15cm"',
			text: `fo:font-size="9pt" fo:color="${c.accent}" fo:text-transform="uppercase" ` +
				'fo:letter-spacing="0.03cm"',
		}) +

		// The agenda
		paragraphStyle('Contents_20_Heading', {
			display: 'Contents Heading',
			parent: 'Minutes_20_Section',
			className: 'index',
		}) +
		Array.from({ length: 3 }, (_, index) => paragraphStyle(`Contents_20_${index + 1}`, {
			display: `Contents ${index + 1}`,
			parent: 'Standard',
			className: 'index',
		}, {
			paragraph: `fo:margin-left="${index * 0.6}cm" fo:margin-bottom="0.12cm"`,
			tabStops: rightTabStop(true),
			text: index ? `fo:font-size="10pt" fo:color="${c.muted}"` : 'fo:font-size="10.5pt"',
		})).join('') +

		// Tables
		paragraphStyle('Table_20_Contents', {
			display: 'Table Contents',
			parent: 'Standard',
			className: 'extra',
		}) +
		paragraphStyle('Table_20_Heading', {
			display: 'Table Heading',
			parent: 'Table_20_Contents',
			className: 'extra',
		}, {
			text: `fo:font-size="8pt" fo:font-weight="bold" fo:color="${c.accent}" ` +
				'fo:text-transform="uppercase" fo:letter-spacing="0.03cm"',
		}) +
		paragraphStyle('Table_20_Label', {
			display: 'Tabellenbeschriftung',
			parent: 'Table_20_Contents',
			className: 'extra',
		}, {
			text: `fo:font-size="9pt" fo:font-weight="bold" fo:color="${c.muted}"`,
		}) +
		paragraphStyle('Table_20_Note', {
			display: 'Table Note',
			parent: 'Table_20_Contents',
			className: 'extra',
		}, {
			paragraph: 'fo:margin-top="0.03cm"',
			text: `fo:font-size="8.5pt" fo:color="${c.muted}"`,
		}) +

		// Running header and footer
		paragraphStyle('Header', { parent: 'Standard', className: 'extra' }, {
			paragraph: `fo:padding-bottom="0.12cm" fo:border-bottom="0.5pt solid ${c.rule}"`,
			tabStops: rightTabStop(),
			text: `fo:font-size="8.5pt" fo:color="${c.muted}"`,
		}) +
		paragraphStyle('Footer', { parent: 'Standard', className: 'extra' }, {
			paragraph: 'fo:text-align="center"',
			text: `fo:font-size="8.5pt" fo:color="${c.muted}"`,
		}) +

		'<style:style style:name="Strong_20_Emphasis" style:display-name="Strong Emphasis" ' +
		'style:family="text">' +
		'<style:text-properties fo:font-weight="bold"/>' +
		'</style:style>' +
		'<style:style style:name="Index_20_Link" style:display-name="Index Link" style:family="text"/>' +
		'</office:styles>' +
		'<office:automatic-styles>' +
		pageLayout('FirstPageLayout', false) +
		pageLayout('PageLayout', true) +
		'</office:automatic-styles>' +
		'<office:master-styles>' +
		'<style:master-page style:name="Standard" style:page-layout-name="PageLayout">' +
		'<style:header>' +
		'<text:p text:style-name="Header">' +
		`${escapeXml(runningHeader.left)}<text:tab/>${escapeXml(runningHeader.right)}` +
		'</text:p>' +
		'</style:header>' +
		footer +
		'</style:master-page>' +
		'<style:master-page style:name="First_20_Page" style:display-name="First Page" ' +
		'style:page-layout-name="FirstPageLayout" style:next-style-name="Standard">' +
		footer +
		'</style:master-page>' +
		'</office:master-styles>' +
		'</office:document-styles>'
}
