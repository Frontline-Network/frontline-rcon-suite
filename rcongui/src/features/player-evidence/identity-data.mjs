const timestampPattern = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/i;
const validDate = value => value instanceof Date && Number.isFinite(value.getTime());

/**
 * Player-name observations can contain server wall time without an offset.
 * Preserve that calendar value; only explicit offsets represent known instants.
 * timeZone is optional so normal display follows the user's browser timezone.
 */
export function formatRecordedNameDate(value, { timeZone, locale = 'de-DE', translate = value => value } = {}) {
  const options = { dateStyle: 'medium', timeStyle: 'short', ...(timeZone ? { timeZone } : {}) };
  if (value instanceof Date) return validDate(value) ? value.toLocaleString(locale, options) : '–';
  if (typeof value !== 'string') return '–';
  const match = timestampPattern.exec(value.trim());
  if (!match) return '–';
  const [, year, month, day, hour, minute, second = '00', fraction = '', offset] = match;
  const [y, m, d, h, min, s] = [year, month, day, hour, minute, second].map(Number);
  const milliseconds = Number(fraction.slice(0, 3).padEnd(3, '0'));
  const calendar = new Date(0);
  calendar.setUTCFullYear(y, m - 1, d);
  calendar.setUTCHours(h, min, s, milliseconds);
  if (calendar.getUTCFullYear() !== y || calendar.getUTCMonth() !== m - 1 ||
      calendar.getUTCDate() !== d || calendar.getUTCHours() !== h ||
      calendar.getUTCMinutes() !== min || calendar.getUTCSeconds() !== s) return '–';

  if (!offset) {
    return `${calendar.toLocaleString(locale, { ...options, timeZone: 'UTC' })} · ${translate('Zeitzone unbekannt')}`;
  }
  const normalized = `${year}-${month}-${day}T${hour}:${minute}:${second}.${String(milliseconds).padStart(3, '0')}${offset.toUpperCase()}`;
  const instant = new Date(normalized);
  return validDate(instant) ? instant.toLocaleString(locale, options) : '–';
}
