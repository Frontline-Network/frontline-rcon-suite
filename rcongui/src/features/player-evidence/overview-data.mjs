const missing = 'Nicht aufgezeichnet';
const dateOptions = { dateStyle: 'medium' };
const timeOptions = { hour: '2-digit', minute: '2-digit' };
const timestampPattern = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/i;

const validDate = value => value instanceof Date && Number.isFinite(value.getTime());

function eventDate(microseconds) {
  if (!['number', 'string', 'bigint'].includes(typeof microseconds) ||
      (typeof microseconds === 'string' && !microseconds.trim())) return null;
  const value = Number(microseconds);
  if (!Number.isSafeInteger(value)) return null;
  const date = new Date(value / 1000);
  return validDate(date) ? date : null;
}

function recordedTimestamp(value, microseconds) {
  const event = eventDate(microseconds);
  if (event) return { instant: event, display: event, legacy: false };
  if (validDate(value)) return { instant: value, display: value, legacy: false };
  if (typeof value !== 'string') return null;
  const match = timestampPattern.exec(value.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second = '00', fraction = '', offset] = match;
  const parts = [year, month, day, hour, minute, second].map(Number);
  const [y, m, d, h, min, s] = parts;
  const milliseconds = Number(fraction.slice(0, 3).padEnd(3, '0'));
  // This Date is only a formatting container for a legacy calendar value,
  // never an inferred UTC instant. Validate before JS can roll an invalid date forward.
  const calendar = new Date(0);
  calendar.setUTCFullYear(y, m - 1, d);
  calendar.setUTCHours(h, min, s, milliseconds);
  if (calendar.getUTCFullYear() !== y || calendar.getUTCMonth() !== m - 1 ||
      calendar.getUTCDate() !== d || calendar.getUTCHours() !== h ||
      calendar.getUTCMinutes() !== min || calendar.getUTCSeconds() !== s) return null;
  if (!offset) return { instant: null, display: calendar, legacy: true };
  const normalized = `${year}-${month}-${day}T${hour}:${minute}:${second}.${String(milliseconds).padStart(3, '0')}${offset.toUpperCase()}`;
  const instant = new Date(normalized);
  return validDate(instant) ? { instant, display: instant, legacy: false } : null;
}

function formatted(timestamp, locale) {
  const zone = timestamp.legacy ? { timeZone: 'UTC' } : {};
  return {
    date: timestamp.display.toLocaleDateString(locale, { ...dateOptions, ...zone }),
    time: timestamp.display.toLocaleTimeString(locale, { ...timeOptions, ...zone }),
  };
}

/**
 * Sessions with absolute starts are sorted newest first. If a valid legacy
 * start has no timezone, retain the API's recorded order for the whole list:
 * absolute instants and server wall times cannot safely be compared.
 * Invalid starts are omitted. Legacy values have labels but no inferred Date.
 */
export function overviewSessions(profile, { locale = 'de-DE' } = {}) {
  const sessions = (Array.isArray(profile?.sessions) ? profile.sessions : []).flatMap(session => {
    if (!session || typeof session !== 'object') return [];
    const start = recordedTimestamp(session.start, session.start_event_us);
    if (!start) return [];
    const end = recordedTimestamp(session.end, session.end_event_us);
    const startDisplay = formatted(start, locale);
    const endDisplay = end && formatted(end, locale);
    const elapsed = start.instant && end?.instant ? (end.instant.getTime() - start.instant.getTime()) / 1000 : null;
    const sameCalendarDay = end && start.legacy === end.legacy && startDisplay.date === endDisplay.date;
    return [{
      ...session,
      started: start.instant,
      ended: end?.instant || null,
      ambiguousTimezone: start.legacy || !!end?.legacy,
      durationSeconds: elapsed !== null && elapsed >= 0 ? elapsed : null,
      startLabel: startDisplay.time,
      endLabel: endDisplay ? (sameCalendarDay ? endDisplay.time : `${endDisplay.date}, ${endDisplay.time}`) : null,
      dateLabel: startDisplay.date,
    }];
  });
  return sessions.every(session => session.started)
    ? sessions.sort((a, b) => b.started.getTime() - a.started.getTime())
    : sessions;
}

/** A label for an overviewSessions entry, explicitly qualifying legacy wall time. */
export function lastSessionLabel(session, { translate = value => value } = {}) {
  if (!session?.dateLabel || !session?.startLabel) return translate(missing);
  const label = `${session.dateLabel}, ${session.startLabel}`;
  return !session.started && session.ambiguousTimezone ? `${label} · ${translate('Zeitzone unbekannt')}` : label;
}

/** Compare legacy wall times as recorded, without inventing their timezone. */
export function filterRecordedSessions(records, { from = '', till = '' } = {}) {
  const matches = (value, bound, upper) => {
    if (!bound) return true;
    if (typeof value !== 'string' || !value) return false;
    if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) {
      const stamp = Date.parse(value), limit = Date.parse(bound) + (upper && bound.length === 16 ? 59999 : 0);
      return Number.isFinite(stamp) && (upper ? stamp <= limit : stamp >= limit);
    }
    const calendar = value.replace(' ', 'T').slice(0, bound.length);
    return upper ? calendar <= bound : calendar >= bound;
  };
  return (Array.isArray(records) ? records : []).filter(record => matches(record.start, from, false) && matches(record.end, till, true));
}
