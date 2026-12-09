/** Only the operator-issued Google upload capability may leave the CRCON transport. */
export function googleUploadRequest(sessionUrl, { headers, body, signal } = {}) {
  const url = new URL(sessionUrl);
  if (url.origin !== 'https://www.googleapis.com' || url.username || url.password ||
      !/^\/upload\/drive\/v3\/files(?:\/[A-Za-z0-9_-]+)?$/.test(url.pathname) || !url.searchParams.get('upload_id')) {
    throw new Error('Invalid Google upload capability');
  }
  const range = headers?.['Content-Range'];
  if (Object.keys(headers || {}).some(key => key !== 'Content-Range') ||
      typeof range !== 'string' || !/^bytes (?:\*|\d+-\d+)\/\d+$/.test(range)) {
    throw new Error('Invalid Google upload headers');
  }
  // Never send a CRCON session, API token or CSRF token to the storage provider.
  return fetch(url.href, { method: 'PUT', credentials: 'omit', redirect: 'error',
    headers: { 'Content-Range': range }, body, signal });
}
