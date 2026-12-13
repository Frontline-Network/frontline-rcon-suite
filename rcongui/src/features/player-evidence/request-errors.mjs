import { playerEditorError } from '../../hooks/player-editor-errors.mjs';

// Only controlled API messages are translated; case and evidence content is preserved.
const messages = {
  "A log line does not belong to this player/server": "Eine Protokollzeile gehört nicht zu diesem Spieler oder Server.",
  "Action does not belong to this player": "Diese Maßnahme gehört nicht zu diesem Spieler.",
  "An original cannot be replaced after verification": "Ein geprüftes Original kann nicht ersetzt werden.",
  "Case not found on this server": "Dieser Vorfall wurde auf diesem Server nicht gefunden.",
  "End must follow start": "Die Endzeit muss nach der Startzeit liegen.",
  "Evidence not found": "Der Beleg wurde nicht gefunden.",
  "Evidence was removed": "Dieser Beleg wurde entfernt.",
  "Invalid video timestamp": "Die Zeitangabe für das Video ist ungültig.",
  "Player record not found": "Die Spielerakte wurde nicht gefunden.",
  "Select between one and twenty log lines": "Wähle zwischen einer und zwanzig Protokollzeilen aus.",
  "The case changed. Refresh before saving.": "Der Vorfall wurde geändert. Lade ihn vor dem Speichern neu.",
  "Unknown category": "Die Vorfallkategorie ist ungültig.",
  "Unknown operation": "Diese Aktion wird nicht unterstützt.",
  "Unsupported evidence type": "Dieser Belegtyp wird nicht unterstützt.",
  "Use the log snapshot endpoint": "Sichere Protokollzeilen über die Protokollauswahl.",
  "Wait for the in-flight player action before adopting this report": "Warte den Abschluss der laufenden Spieleraktion ab, bevor du diese Meldung übernimmst.",
  "An explicit time zone is required": "Bitte gib eine eindeutige Zeitzone an.",
  "File exceeds the upload limit": "Die Datei überschreitet die zulässige Uploadgröße.",
  "Invalid file size": "Die Dateigröße ist ungültig.",
  "Invalid or missing text": "Bitte fülle die erforderlichen Textfelder gültig aus.",
  "Unsupported file format": "Dieses Dateiformat wird nicht unterstützt.",
  "Use an HTTPS link without embedded credentials": "Verwende einen HTTPS-Link ohne eingebettete Zugangsdaten.",
  "Evidence is not available": "Dieser Beleg ist nicht verfügbar.",
  "Expected a JSON object": "Die Eingaben konnten nicht verarbeitet werden. Bitte prüfe das Formular.",
  "Only pending uploads may be resumed": "Nur ausstehende Uploads können fortgesetzt werden.",
  "Player not found": "Der Spieler wurde nicht gefunden.",
  "Request is too large": "Die Anfrage ist zu groß. Bitte reduziere die Eingaben.",
  "This evidence cannot be completed": "Dieser Beleg kann nicht abgeschlossen werden. Bitte prüfe den Uploadstatus.",
  "Permission required": "Für diese Aktion fehlt die erforderliche Berechtigung.",
  "Player evidence is not enabled": "Die Spielerakte ist für diese Installation nicht aktiviert.",
  "Der Beweisspeicher ist für diese Installation noch nicht aktiviert.": "Der Beweisspeicher ist für diese Installation noch nicht aktiviert.",
  "Der zentrale Beweisspeicher ist noch nicht eingerichtet.": "Der zentrale Beweisspeicher ist noch nicht eingerichtet.",
  "Der Beweisspeicher ist vorübergehend nicht erreichbar.": "Der Beweisspeicher ist vorübergehend nicht erreichbar.",
  "Der Beleg ist nicht verfügbar.": "Der Beleg ist nicht verfügbar.",
  "Das Original ist unvollständig, verändert oder nicht mehr verfügbar.": "Das Original ist unvollständig, verändert oder nicht mehr verfügbar.",
  "Das Speicherkontingent ist ausgeschöpft.": "Das Speicherkontingent ist ausgeschöpft.",
  "Der zentrale Speicher ist voll.": "Der zentrale Speicher ist voll.",
  "Die Speicheranfrage konnte nicht abgeschlossen werden.": "Die Speicheranfrage konnte nicht abgeschlossen werden.",
  "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.": "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.",
  "Der angeforderte Eintrag wurde nicht gefunden.": "Der angeforderte Eintrag wurde nicht gefunden.",
  "Die Eingaben konnten nicht verarbeitet werden. Bitte prüfe das Formular.": "Die Eingaben konnten nicht verarbeitet werden. Bitte prüfe das Formular.",
  "Zu viele Anfragen. Bitte warte kurz und versuche es erneut.": "Zu viele Anfragen. Bitte warte kurz und versuche es erneut.",
  "Die Verbindung wurde unterbrochen. Bitte prüfe deine Verbindung und lade erneut.": "Die Verbindung wurde unterbrochen. Bitte prüfe deine Verbindung und lade erneut.",
  "Die Serverantwort konnte nicht verarbeitet werden. Bitte lade erneut.": "Die Serverantwort konnte nicht verarbeitet werden. Bitte lade erneut."
};
const statusMessages = {
  "401": "Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.",
  "403": "Für diese Aktion fehlt die erforderliche Berechtigung.",
  "404": "Der angeforderte Eintrag wurde nicht gefunden.",
  "409": "Der Vorfall wurde geändert. Lade ihn vor dem Speichern neu.",
  "413": "Das Speicherkontingent ist ausgeschöpft.",
  "422": "Die Eingaben konnten nicht verarbeitet werden. Bitte prüfe das Formular.",
  "429": "Zu viele Anfragen. Bitte warte kurz und versuche es erneut.",
  "503": "Der Beweisspeicher ist vorübergehend nicht erreichbar.",
  "507": "Der zentrale Speicher ist voll."
};

export function evidenceErrorKey(data, status) {
  const detail = typeof data?.error === 'string' ? data.error : typeof data?.detail === 'string' ? data.detail : '';
  return (Object.hasOwn(messages, detail) ? messages[detail] : undefined) || (Object.hasOwn(statusMessages, status) ? statusMessages[status] : undefined) || 'Die Anfrage konnte nicht abgeschlossen werden.';
}

// Keep canonical keys on errors: cached queries and open dialogs can outlive a
// language change. Never render unknown backend diagnostics as user-facing copy.
const localMessages = new Set([
  ...Object.values(messages), ...Object.values(statusMessages),
  'Die Anfrage konnte nicht abgeschlossen werden.',
  'Ungültiges Uploadziel',
  'Die Uploadsitzung ist abgelaufen. Bitte den ausstehenden Upload entfernen und neu beginnen.',
  'Upload nicht abgeschlossen',
  'Uploadfortschritt konnte nicht bestätigt werden.',
  'Uploadstatus unklar. Bitte erneut prüfen.',
  'Bitte dieselbe Originaldatei auswählen. Größe und Format stimmen nicht überein.',
  'Upload pausiert. Der Beleg bleibt zum Fortsetzen in der Akte.',
]);

export function createEvidenceError(messageKey, translate, options = {}) {
  const key = localMessages.has(messageKey) ? messageKey : evidenceErrorKey({}, options.status);
  const error = new Error(translate(key), { cause: options.cause });
  error.messageKey = key;
  if (options.status !== undefined) error.status = options.status;
  if (options.evidence_id !== undefined) error.evidence_id = options.evidence_id;
  return error;
}

export function evidenceErrorMessage(error, translate) {
  if (error?.name === 'CsrfError') {
    // Evidence copy normally uses its own namespace; security guidance belongs to shared UI copy.
    return playerEditorError(error, (key, options = {}) => translate(key, {
      ns: 'translation', keySeparator: '.', nsSeparator: ':', ...options,
    }), 'sharedOperations.http.csrfSessionChanged');
  }
  const key = typeof error === 'string' ? error : error?.messageKey;
  return translate(localMessages.has(key) ? key : evidenceErrorKey({ error: error?.message }, error?.status));
}

export async function readEvidenceResponse(response, translate, signal) {
  let data;
  try { data = await response.json(); }
  catch (cause) {
    if (signal?.aborted || cause?.name === 'AbortError') throw cause;
    throw createEvidenceError('Die Serverantwort konnte nicht verarbeitet werden. Bitte lade erneut.', translate, { cause, status: response.status });
  }
  if (!data || typeof data !== 'object') {
    throw createEvidenceError('Die Serverantwort konnte nicht verarbeitet werden. Bitte lade erneut.', translate, { cause: data, status: response.status });
  }
  if (!response.ok || data.failed) {
    throw createEvidenceError(evidenceErrorKey(data, response.status), translate, {
      cause: data.error || data.detail, status: response.status, evidence_id: data.evidence_id,
    });
  }
  return data;
}


export function evidenceTransportError(cause, translate, signal) {
  // CSRF rejections are completed security checks, not network interruptions.
  if (signal?.aborted || cause?.name === 'AbortError' || cause?.name === 'CsrfError') return cause;
  return createEvidenceError('Die Verbindung wurde unterbrochen. Bitte prüfe deine Verbindung und lade erneut.', translate, { cause });
}
