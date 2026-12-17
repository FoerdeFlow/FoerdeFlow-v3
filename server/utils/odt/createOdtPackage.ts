import { strToU8, zipSync } from 'fflate'

const odtMimetype = 'application/vnd.oasis.opendocument.text'

/** The namespaces an OpenDocument part may use. */
export const odtNamespaces = [
	'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
	'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"',
	'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"',
	'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"',
	'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"',
	'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"',
	'xmlns:xlink="http://www.w3.org/1999/xlink"',
	'xmlns:dc="http://purl.org/dc/elements/1.1/"',
	'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"',
	'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"',
	'xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0"',
].join(' ')

/**
 * Escapes text for the use in XML content and attribute values.
 *
 * @param value - The text to escape
 * @returns The escaped text
 */
export function escapeXml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll('\'', '&apos;')
}

/**
 * Packs the parts of a text document into an ODT file.
 *
 * The `mimetype` entry goes first and uncompressed, as the OpenDocument
 * specification demands, so that tools can recognise the file by its first
 * bytes.
 *
 * @param document - The parts of the document: the title stored in the meta
 * data, the `content.xml`, the `styles.xml` and the images referenced as
 * `Pictures/<name>`
 * @returns The content of the ODT file
 */
export function createOdtPackage(document: {
	title: string
	content: string
	styles: string
	pictures?: Record<string, { data: Uint8Array, mediaType: string }>
}): Buffer {
	const now = new Date().toISOString().replace(/\.\d{3}Z$/, '')
	const pictures = Object.entries(document.pictures ?? {})

	const meta = '<?xml version="1.0" encoding="UTF-8"?>' +
		`<office:document-meta ${odtNamespaces} office:version="1.3">` +
		'<office:meta>' +
		'<meta:generator>FördeFlow</meta:generator>' +
		`<dc:title>${escapeXml(document.title)}</dc:title>` +
		`<meta:creation-date>${now}</meta:creation-date>` +
		`<dc:date>${now}</dc:date>` +
		'</office:meta>' +
		'</office:document-meta>'

	const manifest = '<?xml version="1.0" encoding="UTF-8"?>' +
		'<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" ' +
		'manifest:version="1.3">' +
		'<manifest:file-entry manifest:full-path="/" manifest:version="1.3" ' +
		`manifest:media-type="${odtMimetype}"/>` +
		'<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
		'<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' +
		'<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>' +
		pictures.map(([ name, picture ]) =>
			`<manifest:file-entry manifest:full-path="Pictures/${escapeXml(name)}" ` +
			`manifest:media-type="${escapeXml(picture.mediaType)}"/>`,
		).join('') +
		'</manifest:manifest>'

	return Buffer.from(zipSync({
		mimetype: [ strToU8(odtMimetype), { level: 0 } ],
		'content.xml': strToU8(document.content),
		'styles.xml': strToU8(document.styles),
		'meta.xml': strToU8(meta),
		...Object.fromEntries(pictures.map(([ name, picture ]) => [
			`Pictures/${name}`,
			[ picture.data, { level: 0 } ] as const,
		])),
		'META-INF/manifest.xml': strToU8(manifest),
	}))
}
