import { isInformationalPlayerMessage, isPlayerMessage } from '../../utils/player-warnings.mjs';
import { utcTime } from './utils.mjs';

const actionLabels = {
  KICK: 'Kick', PUNISH: 'Bestrafung', TEMPBAN: 'Temporäre Sperre', PERMABAN: 'Dauerhafte Sperre', MESSAGE: 'Nachricht',
};
const caseEventLabels = {
  created: 'Vorfall angelegt', case_created: 'Vorfall angelegt', case_promoted: 'Als dauerhaften Fall übernommen',
  case_edited: 'Vorfall bearbeitet', edit: 'Vorfall bearbeitet', case_note: 'Fallnotiz ergänzt', note: 'Fallnotiz ergänzt',
  claim: 'Vorfall übernommen', unclaim: 'Zuweisung aufgehoben', reassign: 'Vorfall neu zugewiesen',
  resolved: 'Vorfall abgeschlossen', dismissed: 'Vorfall verworfen', reopen: 'Vorfall wieder geöffnet',
  case_action_linked: 'Maßnahme dem Vorfall zugeordnet', action_started: 'Maßnahme im Vorfall angefordert',
  action: 'Maßnahme im Vorfall ausgeführt', action_failed: 'Maßnahme im Vorfall fehlgeschlagen',
  evidence_added: 'Beleg hinzugefügt', evidence_verified: 'Originalbeleg gesichert', evidence_removed: 'Beleg entfernt',
  evidence_cleanup_complete: 'Entfernung des Belegs bestätigt', case_exported: 'Vorfall exportiert',
  subject_added: 'Beteiligung erfasst', subject_confirmed: 'Beteiligung bestätigt', subject_rejected: 'Zuordnung verworfen',
  subject_primary: 'Hauptzuordnung geändert', link_target: 'Spielerzuordnung geändert', report_admin: 'Meldung ergänzt',
  cancel_leadership_vote: 'Abstimmung abgebrochen',
};

const array = value => Array.isArray(value) ? value : [];
const text = value => typeof value === 'string' ? value.trim() : '';
const identity = (source, record, fallback) => record?.id !== null && record?.id !== undefined && String(record.id) !== ''
  ? `${source}:${record.id}` : `${source}:unidentified:${fallback}`;

function eventContent(event, translate) {
  const payload = event.payload || {};
  if (event.event_type === 'case_action_linked') {
    const receipt = payload.action || {};
    const title = translate(actionLabels[receipt.action_type] || text(receipt.action_type) || 'Maßnahme');
    return translate('Verknüpft: {{value0}}{{value1}}', { value0: title, value1: text(receipt.reason) ? ` · ${text(receipt.reason)}` : '' });
  }
  return [payload.text, payload.note, payload.reason, payload.description, payload.title,
    payload.arguments?.reason, payload.error].map(text).find(Boolean) || '';
}

/** Merge stored records without treating a case reference as a second execution. */
export function buildPlayerActivity(profile, cases = [], translate = (value, variables = {}) => value.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? '')) {
  const rows = [];
  array(profile?.received_actions).forEach((action, index) => {
    if (!action || typeof action !== 'object') return;
    const message = isPlayerMessage(action);
    const informational = isInformationalPlayerMessage(action);
    rows.push({
      key: identity('action', action, index),
      kind: message ? 'messages' : 'actions',
      source: translate(informational ? 'Automatische Information' : message ? 'Spielernachricht' : 'Maßnahmenprotokoll'),
      title: translate(informational ? 'Informationsnachricht' : actionLabels[action.action_type] || text(action.action_type) || 'Gespeicherte Aktion'),
      content: text(action.reason), author: text(action.by), at: action.time,
      timestamp: utcTime(action.time), informational, actionType: action.action_type,
    });
  });
  array(profile?.comments).forEach((note, index) => {
    if (!note || typeof note !== 'object') return;
    rows.push({
      key: identity('comment', note, index), kind: 'notes', source: translate('Spielernotiz'), title: translate('Notiz zum Spieler'),
      content: text(note.content), author: text(note.by), at: note.creation_time,
      timestamp: utcTime(note.creation_time), informational: false,
    });
  });
  array(cases).forEach((incident, caseIndex) => {
    if (!incident || typeof incident !== 'object') return;
    array(incident.events).forEach((event, index) => {
      if (!event || typeof event !== 'object') return;
      rows.push({
        key: identity('event', event, `${incident.id ?? caseIndex}:${index}`), kind: 'cases', source: translate('Fallchronik'),
        title: translate(caseEventLabels[event.event_type] || 'Fallereignis'), content: eventContent(event, translate),
        author: text(event.actor), at: event.created_at, timestamp: utcTime(event.created_at), informational: false,
        caseId: incident.id, caseTitle: text(incident.case_details?.title) || text(incident.reason) || translate('Dokumentierter Vorfall'),
      });
    });
  });
  const unique = [...new Map(rows.map(row => [row.key, row])).values()];
  return unique.sort((a, b) => {
    const aTime = Number.isFinite(a.timestamp) ? a.timestamp : -Infinity;
    const bTime = Number.isFinite(b.timestamp) ? b.timestamp : -Infinity;
    return aTime === bTime ? 0 : bTime - aTime;
  });
}

export function filterPlayerActivity(rows, { kind = '', search = '', author = '', actionType = '', from = '', till = '' } = {}) {
  const term = String(search).trim().toLocaleLowerCase('de-DE');
  const actor = String(author).trim().toLocaleLowerCase('de-DE');
  const lower = from ? Date.parse(from) : -Infinity;
  const upper = till ? Date.parse(till) + (till.length === 16 ? 59999 : 0) : Infinity;
  return rows.filter(row => (!kind || row.kind === kind) && (!actionType || row.actionType === actionType)
    && (!actor || row.author?.toLocaleLowerCase('de-DE').includes(actor))
    && ((!from && !till) || (Number.isFinite(row.timestamp) && row.timestamp >= lower && row.timestamp <= upper))
    && (!term || [row.title, row.content, row.author, row.source, row.caseTitle].filter(Boolean).join(' ').toLocaleLowerCase('de-DE').includes(term)));
}
