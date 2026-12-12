import os
import time
from threading import Lock
from urllib.parse import urlsplit
import httpx


class DriveError(Exception):
    pass


class Drive:
    """Drive v3 adapter; secrets and session URLs must never be logged."""
    def __init__(self, refresh):
        self.refresh, self.cached, self.until, self.lock = refresh, None, 0, Lock()

    def token(self):
        with self.lock:
            if self.until < time.monotonic():
                result = httpx.post('https://oauth2.googleapis.com/token', data={
                    'client_id': os.environ['EVIDENCE_GOOGLE_CLIENT_ID'],
                    'client_secret': os.environ['EVIDENCE_GOOGLE_CLIENT_SECRET'],
                    'refresh_token': self.refresh(), 'grant_type': 'refresh_token'}, timeout=30)
                if result.status_code != 200:
                    raise DriveError('Operator must reconnect Google Drive')
                data = result.json()
                self.cached, self.until = data['access_token'], time.monotonic() + data.get('expires_in', 3600) - 60
            return self.cached

    def request(self, method, path, **kwargs):
        result = httpx.request(method, 'https://www.googleapis.com/drive/v3/' + path,
            headers={'Authorization': 'Bearer ' + self.token()}, timeout=30, **kwargs)
        if result.status_code >= 400:
            raise DriveError('Drive request failed or file is unavailable')
        return result.json() if result.content else {}

    def allocate(self):
        return self.request('GET', 'files/generateIds', params={'count': 1, 'space': 'drive'})['ids'][0]

    def folder(self, tenant_id):
        data = {'name': 'CRCON-' + tenant_id, 'mimeType': 'application/vnd.google-apps.folder'}
        if os.getenv('EVIDENCE_DRIVE_ROOT_FOLDER'):
            data['parents'] = [os.environ['EVIDENCE_DRIVE_ROOT_FOLDER']]
        return self.request('POST', 'files', params={'fields': 'id', 'supportsAllDrives': 'true'}, json=data)['id']

    def capacity(self):
        q = self.request('GET', 'about', params={'fields': 'storageQuota'}).get('storageQuota', {})
        return max(0, int(q['limit']) - int(q.get('usage', 0))) if q.get('limit') else None

    def create(self, file_id, folder, object_id, mime):
        self.request('POST', 'files', params={'supportsAllDrives': 'true'}, json={
            'id': file_id, 'name': object_id, 'parents': [folder], 'mimeType': mime})

    def resume(self, file_id, mime, size, origin=None):
        headers = {'Authorization': 'Bearer ' + self.token(), 'Content-Type': 'application/json',
            'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': str(size)}
        # Google binds CORS on subsequent PUT responses to the initiating request.
        if origin:
            headers['Origin'] = origin
        result = httpx.patch('https://www.googleapis.com/upload/drive/v3/files/' + file_id,
            params={'uploadType': 'resumable', 'supportsAllDrives': 'true'}, json={},
            headers=headers, timeout=30)
        location = result.headers.get('Location', '')
        if result.status_code != 200 or not location.startswith('https://www.googleapis.com/'):
            raise DriveError('Cannot initialize upload')
        return location

    def metadata(self, file_id):
        return self.request('GET', 'files/' + file_id, params={'supportsAllDrives': 'true',
            'fields': 'id,size,mimeType,sha256Checksum,md5Checksum,headRevisionId,trashed,thumbnailLink,videoMediaMetadata'})

    def delete(self, file_id):
        result = httpx.delete('https://www.googleapis.com/drive/v3/files/' + file_id,
            params={'supportsAllDrives': 'true'}, headers={'Authorization': 'Bearer ' + self.token()}, timeout=30)
        if result.status_code not in {204, 404}:
            raise DriveError('Drive cleanup is pending')

    def stream(self, file_id, byte_range=None, thumbnail=None):
        url = 'https://www.googleapis.com/drive/v3/files/' + file_id + '?alt=media&supportsAllDrives=true'
        if thumbnail:
            host = urlsplit(thumbnail).hostname or ''
            if not (host.endswith('.googleusercontent.com') or host.endswith('.google.com')):
                raise DriveError('Invalid thumbnail origin')
            url = thumbnail
        client = httpx.Client(timeout=60)
        headers = {'Authorization': 'Bearer ' + self.token()}
        if byte_range:
            headers['Range'] = byte_range
        try:
            response = client.send(client.build_request('GET', url, headers=headers), stream=True)
            if response.status_code not in {200, 206}:
                response.close()
                raise DriveError('Media is currently unavailable')
        except Exception:
            client.close()
            raise

        def chunks():
            try:
                yield from response.iter_bytes(65536)
            finally:
                response.close()
                client.close()
        return response.status_code, response.headers, chunks()
