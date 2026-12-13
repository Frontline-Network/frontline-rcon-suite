import { utcTime } from './utils.mjs';

/** Preserve every stored entry and group by case ID, newest entries/groups first. */
export function groupEvidenceByCase(items = [], translate = value => value) {
  const timestamp = item => {
    const value = utcTime(item.created_at);
    return Number.isFinite(value) ? value : -Infinity;
  };
  const sorted = [...items].sort((a, b) => {
    const aTime = timestamp(a);
    const bTime = timestamp(b);
    return aTime === bTime ? 0 : bTime - aTime;
  });
  const groups = new Map();
  for (const item of sorted) {
    const key = item.caseId ?? null;
    if (!groups.has(key)) groups.set(key, {
      caseId: key,
      title: item.caseTitle || translate(key !== null ? 'Dokumentierter Vorfall' : 'Ohne Vorfallzuordnung'),
      items: [],
    });
    groups.get(key).items.push(item);
  }
  return [...groups.values()];
}
