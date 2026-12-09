import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleUploadRequest } from './google-upload.mjs';

const valid = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=fixture';
test('only the exact Google resumable-upload capability is accepted', () => {
  for (const url of ['https://rcon3.fln.gg/api/kick', 'http://www.googleapis.com/upload/drive/v3/files?upload_id=x',
    'https://www.googleapis.com.evil.invalid/upload/drive/v3/files?upload_id=x',
    'https://user:password@www.googleapis.com/upload/drive/v3/files?upload_id=x',
    'https://www.googleapis.com/other?upload_id=x', 'https://www.googleapis.com/upload/drive/v3/files']) {
    assert.throws(() => googleUploadRequest(url), /Invalid Google upload capability/);
  }
});
test('provider upload omits credentials, rejects redirects and strips caller transport options', async () => {
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (...args) => { requests.push(args); return { ok: true }; };
  try {
    const body = new Blob(['fixture']);
    await googleUploadRequest(valid, { headers: { 'Content-Range': 'bytes 0-6/7' }, body,
      credentials: 'include', method: 'POST' });
    const [url, options] = requests[0];
    assert.equal(url, valid);
    assert.equal(options.method, 'PUT');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(options.headers, { 'Content-Range': 'bytes 0-6/7' });
    assert.equal(options.body, body);
    for (const headers of [{ 'X-CSRFToken': 'secret', 'Content-Range': 'bytes */7' },
      { Authorization: 'Bearer secret', 'Content-Range': 'bytes */7' }, { 'Content-Range': 'invalid' }]) {
      assert.throws(() => googleUploadRequest(valid, { headers }), /Invalid Google upload headers/);
    }
    await googleUploadRequest(valid.replace('/files?', '/files/existing-file_123?'), { headers: { 'Content-Range': 'bytes */7' } });
    assert.equal(requests.length, 2);
  } finally { globalThis.fetch = original; }
});
