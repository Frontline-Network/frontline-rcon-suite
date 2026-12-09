import { googleUploadRequest } from './google-upload.mjs';
import { copy } from './copy';
import { fetchWithCsrf } from '@/utils/fetchUtils';

export const evidenceUrl = (path) => new URL(`player-evidence/v1/${path}`, new URL(process.env.REACT_APP_API_URL || '/', window.location.origin)).toString();

export async function evidenceRequest(path, payload, signal) {
  const response = await fetchWithCsrf(evidenceUrl(path), {
    method: payload === undefined ? 'GET' : 'POST', credentials: 'include', signal,
    headers: { 'Content-Type': 'application/json' },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const data = await response.json();
  if (!response.ok || data.failed) {
    const error = new Error(data.error || copy("Die Anfrage konnte nicht abgeschlossen werden."));
    error.status = response.status;
    error.evidence_id = data.evidence_id;
    throw error;
  }
  return data;
}

export async function evidenceCapabilities(signal) {
  try { return await evidenceRequest('capabilities', undefined, signal); }
  catch { return { enabled: false, permissions: {} }; }
}

export async function uploadFile(sessionUrl, file, onProgress, signal) {
  if (new URL(sessionUrl).origin !== 'https://www.googleapis.com') throw new Error(copy("Ungültiges Uploadziel"));
  const status = await googleUploadRequest(sessionUrl, { method: 'PUT', headers: { 'Content-Range': `bytes */${file.size}` }, signal });
  if (status.ok) { onProgress(100); return; }
  if (status.status !== 308) throw new Error(copy("Die Uploadsitzung ist abgelaufen. Bitte den ausstehenden Upload entfernen und neu beginnen."));
  let offset = Number(status.headers.get('Range')?.match(/-(\d+)$/)?.[1] ?? -1) + 1;
  const chunkSize = 8 * 1024 * 1024;
  let retries = 0;
  while (offset < file.size) {
    const end = Math.min(file.size, offset + chunkSize);
    try {
      const response = await googleUploadRequest(sessionUrl, { method: 'PUT', signal,
        headers: { 'Content-Range': `bytes ${offset}-${end - 1}/${file.size}` }, body: file.slice(offset, end) });
      if (response.ok) { onProgress(100); return; }
      if (response.status !== 308) throw new Error(copy("Upload nicht abgeschlossen"));
      const acknowledged = response.headers.get('Range')?.match(/-(\d+)$/)?.[1];
      if (acknowledged === undefined) throw new Error(copy("Uploadfortschritt konnte nicht bestätigt werden."));
      offset = Number(acknowledged) + 1;
      onProgress(Math.round(offset / file.size * 100));
      retries = 0;
    } catch (error) {
      if (signal?.aborted || ++retries > 3) throw error;
      const check = await googleUploadRequest(sessionUrl, { method: 'PUT', signal, headers: { 'Content-Range': `bytes */${file.size}` } });
      if (check.ok) { onProgress(100); return; }
      if (check.status !== 308) throw error;
      offset = Number(check.headers.get('Range')?.match(/-(\d+)$/)?.[1] ?? -1) + 1;
    }
  }
  throw new Error(copy("Uploadstatus unklar. Bitte erneut prüfen."));
}
