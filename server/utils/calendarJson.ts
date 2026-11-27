/** Ein Termin, wie ihn der JSON-Feed ausgibt. */
export interface CalendarJsonEntry {
	uid: string
	summary: string
	allDay: boolean
	/**
	 * Bei einem ganztägigen Termin der Tag als `2026-09-28`, sonst der
	 * Zeitpunkt in ISO 8601 und UTC.
	 */
	start: string
	/**
	 * Wie `start`; bei einem ganztägigen Termin der letzte Tag einschließlich.
	 * `null`, wenn der Termin ein Zeitpunkt ist.
	 */
	end: string | null
	location: string | null
	description: string | null
	conferenceUrl: string | null
	categories: string[]
	cancelled: boolean
}

/** Der vollständige JSON-Feed eines Kalender-Abos. */
export interface CalendarJson {
	name: string
	generatedAt: string
	timeZone: string
	entries: CalendarJsonEntry[]
}

/**
 * Baut den JSON-Feed aus denselben Einträgen wie der ICS-Feed, damit beide
 * Formate stets dieselben Termine zeigen.
 *
 * @param events - Die Termine
 * @param options - Name des Kalenders und der Zeitpunkt der Erzeugung
 * @returns Der Inhalt des JSON-Feeds
 */
export function buildCalendarJson(
	events: IcsEvent[],
	options: { name: string, now: Date },
): CalendarJson {
	return {
		name: options.name,
		generatedAt: options.now.toISOString(),
		timeZone: 'Europe/Berlin',
		entries: events.map((event) => {
			const allDay = event.allDay ?? false
			const format = (date: Date) => allDay ? formatCalendarDay(date) : date.toISOString()
			return {
				uid: event.uid,
				summary: event.summary,
				allDay,
				start: format(event.start),
				// Ganztägig hat immer ein Ende, wie im ICS-Feed.
				end: allDay
					? format(event.end ?? event.start)
					: event.end ? format(event.end) : null,
				location: event.location ?? null,
				description: event.description ?? null,
				conferenceUrl: event.conferenceUrl ?? null,
				categories: (event.categories ?? [])
					.filter((category): category is string => Boolean(category)),
				cancelled: event.cancelled ?? false,
			}
		}),
	}
}
