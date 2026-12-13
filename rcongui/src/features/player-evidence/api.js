import { createEvidenceError, evidenceTransportError, readEvidenceResponse } from './request-errors.mjs';
import { googleUploadRequest } from './google-upload.mjs';
import { copy } from './copy';
import { fetchWithCsrf } from '@/utils/fetchUtils';

export const evidenceUrl = (path) => new URL(`player-evidence/v1/${path}`, new URL(process.env.REACT_APP_API_URL || '/', window.location.origin)).toString();

export async function evidenceRequest(path, payload, signal) {
  let response;
  try { response = await fetchWithCsrf(evidenceUrl(path), {
    method: payload === undefined ? 'GET' : 'POST', credentials: 'include', signal,
    headers: { 'Content-Type': 'application/json' },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  }); } catch (cause) {
    throw evidenceTransportError(cause, copy, signal);
  }
  return readEvidenceResponse(response, copy, signal);
}

export async function evidenceCapabilities(signal) {
  try { return await evidenceRequest('capabilities', undefined, signal); }
  catch { return { enabled: false, permissions: {} }; }
}

async function uploadRequest(sessionUrl, options) {
  try { return await googleUploadRequest(sessionUrl, options); }
  catch (cause) {
    if (options.signal?.aborted || cause?.name === 'AbortError') throw cause;
    const invalid = ['Invalid Google upload capability', 'Invalid Google upload headers'].includes(cause?.message);
    throw createEvidenceError(invalid ? 'Ungültiges Uploadziel' : 'Die Verbindung wurde unterbrochen. Bitte prüfe deine Verbindung und lade erneut.', copy, { cause });
  }
}

export async function uploadFile(sessionUrl, file, onProgress, signal) {
  let valid;
  try { valid = new URL(sessionUrl).origin === 'https://www.googleapis.com'; } catch { valid = false; }
  if (!valid) throw createEvidenceError('Ungültiges Uploadziel', copy);
  const status = await uploadRequest(sessionUrl, { method: 'PUT', headers: { 'Content-Range': `bytes */${file.size}` }, signal });
  if (status.ok) { onProgress(100); return; }
  if (status.status !== 308) throw createEvidenceError("Die Uploadsitzung ist abgelaufen. Bitte den ausstehenden Upload entfernen und neu beginnen.", copy);
  let offset = Number(status.headers.get('Range')?.match(/-(\d+)$/)?.[1] ?? -1) + 1;
  const chunkSize = 8 * 1024 * 1024;
  let retries = 0;
  while (offset < file.size) {
    const end = Math.min(file.size, offset + chunkSize);
    try {
      const response = await uploadRequest(sessionUrl, { method: 'PUT', signal,
        headers: { 'Content-Range': `bytes ${offset}-${end - 1}/${file.size}` }, body: file.slice(offset, end) });
      if (response.ok) { onProgress(100); return; }
      if (response.status !== 308) throw createEvidenceError("Upload nicht abgeschlossen", copy);
      const acknowledged = response.headers.get('Range')?.match(/-(\d+)$/)?.[1];
      if (acknowledged === undefined) throw createEvidenceError("Uploadfortschritt konnte nicht bestätigt werden.", copy);
      offset = Number(acknowledged) + 1;
      onProgress(Math.round(offset / file.size * 100));
      retries = 0;
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError' || ++retries > 3) throw error;
      const check = await uploadRequest(sessionUrl, { method: 'PUT', signal, headers: { 'Content-Range': `bytes */${file.size}` } });
      if (check.ok) { onProgress(100); return; }
      if (check.status !== 308) throw error;
      offset = Number(check.headers.get('Range')?.match(/-(\d+)$/)?.[1] ?? -1) + 1;
    }
  }
  throw createEvidenceError("Uploadstatus unklar. Bitte erneut prüfen.", copy);
}
