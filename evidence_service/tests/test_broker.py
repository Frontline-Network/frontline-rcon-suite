import hashlib
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import select
from evidence_service.main import create_app, initialize, Object
from evidence_service.drive import DriveError


PNG = b'\x89PNG\r\n\x1a\n' + b'original screenshot'


class FakeDrive:
    def __init__(self):
        self.files, self.fail_delete, self.origins = {}, False, []
    def allocate(self):
        return str(uuid.uuid4())
    def folder(self, tenant_id):
        return 'folder-' + tenant_id
    def capacity(self):
        return 10**12
    def create(self, file_id, folder, object_id, mime):
        self.files[file_id] = {'data': b'', 'mime': mime, 'folder': folder}
    def resume(self, file_id, mime, size, origin=None):
        self.origins.append(origin)
        return 'https://www.googleapis.com/upload/test/' + file_id
    def metadata(self, file_id):
        f = self.files[file_id]
        return {'size': str(len(f['data'])), 'mimeType': f['mime'], 'trashed': False,
            'sha256Checksum': hashlib.sha256(f['data']).hexdigest(),
            'md5Checksum': hashlib.md5(f['data']).hexdigest(), 'headRevisionId': 'original'}
    def stream(self, file_id, byte_range=None, thumbnail=None):
        data = self.files[file_id]['data']
        if byte_range:
            start, end = byte_range[6:].split('-')
            start, end = int(start or 0), int(end or len(data)-1)
            content = data[start:end+1]
            return 206, {'content-range': f'bytes {start}-{min(end,len(data)-1)}/{len(data)}', 'content-length': str(len(content))}, (x for x in [content])
        return 200, {'content-length': str(len(data))}, (x for x in [data])
    def delete(self, file_id):
        if self.fail_delete:
            raise DriveError('temporary failure')
        self.files.pop(file_id, None)


@pytest.fixture
def broker(tmp_path, monkeypatch):
    monkeypatch.delenv('EVIDENCE_UPLOAD_ORIGINS', raising=False)
    monkeypatch.setenv('EVIDENCE_OPERATOR_TOKEN', 'o'*48)
    monkeypatch.setenv('EVIDENCE_ENCRYPTION_KEY', Fernet.generate_key().decode())
    drive = FakeDrive()
    app = create_app('sqlite:///' + str(tmp_path / 'broker.sqlite'), drive)
    initialize(app)
    client = TestClient(app)
    operator = {'Authorization': 'Bearer ' + 'o'*48}
    def provision(tenant=None, quota=None):
        instance = str(uuid.uuid4())
        data = {'tenant_id': tenant or str(uuid.uuid4()), 'installation_id': instance}
        if quota is not None:
            data['quota'] = quota
        result = client.post('/operator/provision', headers=operator, json=data)
        assert result.status_code == 200
        return {'Authorization': 'Bearer ' + result.json()['installation_token']}, instance, result.json()['tenant_id']
    return client, app, drive, operator, provision


def reserve(broker, headers, data=PNG, mime='image/png', object_id=None):
    client, app, drive, _, _ = broker
    object_id = object_id or str(uuid.uuid4())
    response = client.post('/v1/uploads', headers=headers, json={'id': object_id, 'mime': mime, 'size': len(data)})
    assert response.status_code == 200, response.text
    with app.state.sessions() as session:
        obj = session.get(Object, object_id)
        drive.files[obj.file_id]['data'] = data
    return object_id, response.json()


def test_upload_verify_view_range_and_idempotent_complete(broker):
    client, _, _, _, provision = broker
    headers, _, _ = provision()
    object_id, response = reserve(broker, headers)
    assert 'session_url' in response
    result = client.post(f'/v1/uploads/{object_id}/complete', headers=headers)
    assert result.status_code == 200 and result.json()['sha256Checksum'] == hashlib.sha256(PNG).hexdigest()
    assert client.post(f'/v1/uploads/{object_id}/complete', headers=headers).json() == result.json()
    media = client.get(f'/v1/files/{object_id}/content', headers={**headers, 'Range': 'bytes=0-7'})
    assert media.status_code == 206 and media.content == PNG[:8]
    assert media.headers['cache-control'] == 'private, no-store'
    assert client.get(f'/v1/files/{object_id}/content', headers={**headers, 'Range':'bytes=0-1,4-5'}).status_code == 416


@pytest.mark.parametrize('suffix,method', [('', 'get'), ('/content','get'), ('/thumbnail','get'), ('','delete')])
def test_customer_isolation(broker, suffix, method):
    client, _, _, _, provision = broker
    first, _, _ = provision()
    other, _, _ = provision()
    object_id, _ = reserve(broker, first)
    client.post(f'/v1/uploads/{object_id}/complete', headers=first)
    assert getattr(client, method)(f'/v1/files/{object_id}{suffix}', headers=other).status_code == 404
    assert client.post(f'/v1/uploads/{object_id}/complete', headers=other).status_code == 404
    assert client.post('/v1/uploads', headers=other, json={'id':object_id,'mime':'image/png','size':len(PNG)}).status_code == 404


def test_reservations_consume_quota_and_retries_do_not_double_count(broker):
    client, _, _, _, provision = broker
    headers, _, _ = provision(quota=len(PNG))
    object_id, first = reserve(broker, headers)
    again = client.post('/v1/uploads', headers=headers, json={'id':object_id, 'mime':'image/png','size':len(PNG)})
    assert again.json() == first
    assert client.get('/v1/quota', headers=headers).json()['used'] == len(PNG)
    assert client.post('/v1/uploads', headers=headers, json={'id':str(uuid.uuid4()),'mime':'image/png','size':1}).status_code == 413


def test_revoked_installation_loses_access(broker):
    client, _, _, operator, provision = broker
    headers, instance, _ = provision()
    client.delete('/operator/installations/'+instance, headers=operator)
    assert client.get('/v1/quota', headers=headers).status_code == 401
    assert client.post('/operator/provision', json={}).status_code == 403


def test_modified_original_is_never_silently_accepted(broker):
    client, app, drive, _, provision = broker
    headers, _, _ = provision()
    object_id, _ = reserve(broker, headers)
    client.post(f'/v1/uploads/{object_id}/complete', headers=headers)
    with app.state.sessions() as session:
        drive.files[session.get(Object, object_id).file_id]['data'] = PNG[:-1] + b'X'
    assert client.get(f'/v1/files/{object_id}', headers=headers).status_code == 409
    assert client.get(f'/v1/files/{object_id}/content', headers=headers).status_code == 409


def test_disguised_html_rejected_and_pending_content_not_served(broker):
    client, _, _, _, provision = broker
    headers, _, _ = provision()
    object_id, _ = reserve(broker, headers, b'<html>not an image</html>')
    assert client.post(f'/v1/uploads/{object_id}/complete', headers=headers).status_code == 400
    assert client.get(f'/v1/files/{object_id}/content', headers=headers).status_code == 409


def test_failed_cleanup_disables_access_and_holds_reservation(broker):
    client, _, drive, operator, provision = broker
    headers, _, _ = provision()
    object_id, _ = reserve(broker, headers)
    client.post(f'/v1/uploads/{object_id}/complete', headers=headers)
    drive.fail_delete = True
    assert client.delete(f'/v1/files/{object_id}', headers=headers).status_code == 503
    assert client.get(f'/v1/files/{object_id}/content', headers=headers).status_code == 404
    assert client.get('/v1/quota', headers=headers).json()['used'] == len(PNG)
    drive.fail_delete = False
    assert client.post('/operator/reconcile', headers=operator).json() == {'cleaned': 1, 'failed': 0}
    assert client.get('/v1/quota', headers=headers).json()['used'] == 0


def test_expired_uploads_cleaned_but_ready_evidence_is_retained(broker):
    client, app, _, operator, provision = broker
    headers, _, _ = provision()
    pending, _ = reserve(broker, headers)
    ready, _ = reserve(broker, headers)
    client.post(f'/v1/uploads/{ready}/complete', headers=headers)
    with app.state.sessions.begin() as session:
        for obj in session.scalars(select(Object)):
            obj.created_at = datetime.now(timezone.utc) - timedelta(days=500)
    assert client.post('/operator/reconcile', headers=operator).json()['cleaned'] == 1
    assert client.get(f'/v1/files/{ready}', headers=headers).status_code == 200
    assert client.get(f'/v1/files/{pending}', headers=headers).status_code == 404


@pytest.mark.parametrize('mime,size', [('text/html',20), ('image/svg+xml',20), ('image/png',20_000_001), ('video/mp4',500_000_001)])
def test_format_and_size_limits(broker, mime, size):
    client, _, _, _, provision = broker
    headers, _, _ = provision()
    assert client.post('/v1/uploads', headers=headers, json={'id':str(uuid.uuid4()),'size':size,'mime':mime}).status_code == 400


def test_upload_origin_is_operator_configured_and_installation_scoped(tmp_path, monkeypatch):
    import json
    from evidence_service.main import upload_origins
    instance = str(uuid.uuid4())
    monkeypatch.setenv('EVIDENCE_UPLOAD_ORIGINS', json.dumps({instance: 'https://rcon3.fln.gg'}))
    assert upload_origins() == {instance: 'https://rcon3.fln.gg'}


@pytest.mark.parametrize('origin', ['http://rcon3.fln.gg', 'https://rcon3.fln.gg/',
    'https://user:secret@rcon3.fln.gg', 'https://*.fln.gg', 'https://rcon3.fln.gg?x=1',
    'https://rcon3.fln.gg#x', 'https://rcon3.fln.gg\n'])
def test_upload_origin_rejects_noncanonical_configuration(monkeypatch, origin):
    import json
    from evidence_service.main import upload_origins
    monkeypatch.setenv('EVIDENCE_UPLOAD_ORIGINS', json.dumps({str(uuid.uuid4()): origin}))
    with pytest.raises(ValueError):
        upload_origins()


def test_resumable_session_binds_origin_without_leaking_to_other_installations(broker, monkeypatch):
    import json
    client, app, drive, _, provision = broker
    first, instance, _ = provision()
    second, _, _ = provision()
    monkeypatch.setenv('EVIDENCE_UPLOAD_ORIGINS', json.dumps({instance: 'https://rcon3.fln.gg'}))
    # Restart application against the same DB, as for a changed operator configuration.
    restarted = TestClient(create_app(str(app.state.engine.url), drive))
    for headers in (first, second):
        response = restarted.post('/v1/uploads', headers={**headers, 'Origin': 'https://untrusted.invalid'},
            json={'id': str(uuid.uuid4()), 'mime': 'image/png', 'size': len(PNG)})
        assert response.status_code == 200
    assert drive.origins == ['https://rcon3.fln.gg', None]
