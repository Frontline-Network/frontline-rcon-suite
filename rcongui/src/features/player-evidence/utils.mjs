export const statuses = { new: 'Offen', claimed: 'In Bearbeitung', resolved: 'Abgeschlossen', dismissed: 'Verworfen' };
export const categories = { name: 'Spielername', chat: 'Chat', teamkill: 'Teamkill', cheating: 'Cheating-Verdacht', conduct: 'Verhalten', other: 'Sonstiges' };
export const bytes = (value, { locale = 'de-DE', unit = 'GB' } = {}) => `${((Number(value) || 0) / 1e9).toLocaleString(locale, { maximumFractionDigits: 2 })} ${unit}`;
export function youtubeId(value) {
  try {
    const url = new URL(value);
    let id;
    if (url.protocol !== 'https:') return null;
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
    else if (['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      id = url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1];
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}
export function lastPlayed(profile) {
  const starts = (profile.sessions || []).map(s => s.start).filter(Boolean).map(utcTime).filter(Number.isFinite);
  return starts.length ? new Date(Math.max(...starts)).toISOString() : null;
}
export function utcTime(value) {
  if (!value) return NaN;
  const text = String(value).trim();
  return Date.parse(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text) && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? `${text.replace(' ', 'T')}Z` : text);
}
function localDayBoundary(value, nextDay = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return NaN;
  const [, year, month, day] = match.map(Number);
  const boundary = new Date(0);
  boundary.setHours(0, 0, 0, 0);
  boundary.setFullYear(year, month - 1, day);
  if (boundary.getFullYear() !== year || boundary.getMonth() !== month - 1 || boundary.getDate() !== day) return NaN;
  // Advance the calendar date: local days can contain 23 or 25 hours at DST changes.
  if (nextDay) boundary.setDate(boundary.getDate() + 1);
  return boundary.getTime();
}
export function filterEvidence(items, { search = '', type = '', author = '', from = '', till = '' } = {}) {
  const start = from ? localDayBoundary(from) : null;
  const end = till ? localDayBoundary(till, true) : null;
  return items.filter(e => (!type || e.kind === type) && (!author || e.created_by.toLowerCase().includes(author.toLowerCase())) &&
    (start === null || utcTime(e.created_at) >= start) && (end === null || utcTime(e.created_at) < end) &&
    `${e.details.title || ''} ${e.details.description || ''} ${e.caseTitle || ''}`.toLowerCase().includes(search.toLowerCase()));
}
