import uuid
from datetime import datetime, timedelta, timezone

from evidence_service.tests.test_broker import broker, reserve, PNG


def grant_url(tenant, grant=None):
    return f'/billing/tenants/{tenant}/grants/{grant or uuid.uuid4()}'


def billing(monkeypatch):
    monkeypatch.setenv('EVIDENCE_BILLING_TOKEN', 'b' * 48)
    return {'Authorization': 'Bearer ' + 'b' * 48}


def payload(**changes):
    return {**dict(revision=1, size=1_000_000_000,
                expires_at=(datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
                active=True), **changes}


def test_one_gb_default_is_shared_without_resetting_existing_allowance(broker, monkeypatch):
    client, _, _, operator, provision = broker
    first, _, tenant = provision()
    assert client.get('/v1/quota', headers=first).json()['quota'] == 1_000_000_000
    assert client.get('/v1/quota', headers=first).json()['purchase_enabled'] is False
    monkeypatch.setenv('EVIDENCE_STORAGE_PURCHASE_ENABLED', 'true')
    assert client.get('/v1/quota', headers=first).json()['purchase_enabled'] is True
    assert client.patch('/operator/tenants/' + tenant, headers=operator,
                        json={'quota': 3_000_000_000, 'image_limit': 12345}).status_code == 200
    second, _, _ = provision(tenant=tenant)
    assert client.get('/v1/quota', headers=second).json()['quota'] == 3_000_000_000
    client.patch('/operator/tenants/' + tenant, headers=operator, json={'video_limit': 123456})
    result = client.get('/v1/quota', headers=first).json()
    assert (result['quota'], result['image_limit'], result['video_limit']) == (3_000_000_000, 12345, 123456)


def test_paid_grants_are_idempotent_shared_and_isolated(broker, monkeypatch):
    client, _, _, _, provision = broker
    auth = billing(monkeypatch)
    first, _, tenant = provision()
    second, _, _ = provision(tenant=tenant)
    other, _, other_tenant = provision()
    url, data = grant_url(tenant), payload()
    for _ in range(2):
        assert client.put(url, headers=auth, json=data).status_code == 200
    quota = client.get('/v1/quota', headers=second).json()
    assert (quota['included'], quota['additional'], quota['quota']) == (1_000_000_000, 1_000_000_000, 2_000_000_000)
    assert client.get('/v1/quota', headers=other).json()['additional'] == 0
    assert client.put(url.replace(tenant, other_tenant), headers=auth, json=data).status_code == 409
    assert client.get('/v1/quota', headers=first).json() == quota


def test_revocation_and_expiry_stop_new_uploads_without_deleting_evidence(broker, monkeypatch):
    client, _, _, _, provision = broker
    auth = billing(monkeypatch)
    headers, _, tenant = provision(quota=1)
    url, data = grant_url(tenant), payload(size=len(PNG))
    assert client.put(url, headers=auth, json=data).status_code == 200
    object_id, _ = reserve(broker, headers)
    assert client.post(f'/v1/uploads/{object_id}/complete', headers=headers).status_code == 200
    assert client.put(url, headers=auth, json={**data, 'revision': 2, 'active': False}).status_code == 200
    assert client.put(url, headers=auth, json=data).status_code == 409
    assert client.get('/v1/quota', headers=headers).json()['available'] == 0
    assert client.get(f'/v1/files/{object_id}/content', headers=headers).content == PNG
    assert client.post('/v1/uploads', headers=headers, json={'id': str(uuid.uuid4()), 'mime': 'image/png', 'size': 1}).status_code == 413
    expired = payload(expires_at=(datetime.now(timezone.utc) - timedelta(seconds=1)).isoformat())
    assert client.put(grant_url(tenant), headers=auth, json=expired).status_code == 200
    assert client.get('/v1/quota', headers=headers).json()['additional'] == 0
    assert client.get(f'/v1/files/{object_id}/content', headers=headers).content == PNG
    assert client.delete(f'/v1/files/{object_id}', headers=headers).status_code == 200
    assert client.get('/v1/quota', headers=headers).json()['used'] == 0
    assert client.put(url, headers=auth, json={**data, 'revision': 3}).status_code == 200
    reserve(broker, headers, b'x', 'video/mp4')


def test_billing_credentials_cannot_access_originals_or_operator_configuration(broker, monkeypatch):
    client, _, _, operator, provision = broker
    auth = billing(monkeypatch)
    headers, _, tenant = provision()
    url, data = grant_url(tenant), payload()
    for credentials in ({}, headers, operator):
        assert client.put(url, headers=credentials, json=data).status_code == 403
    assert client.get('/operator/status', headers=auth).status_code == 403
    assert client.get('/v1/quota', headers=auth).status_code == 401
    assert client.get(f'/billing/tenants/{tenant}/quota', headers=auth).status_code == 200


def test_invalid_or_conflicting_grants_are_rejected(broker, monkeypatch):
    client, _, _, _, provision = broker
    auth = billing(monkeypatch)
    _, _, tenant = provision()
    url, data = grant_url(tenant), payload()
    assert client.put(url, headers=auth, json=data).status_code == 200
    assert client.put(url, headers=auth, json={**data, 'size': 2}).status_code == 409
    for change in ({'size': -1}, {'revision': 0}, {'revision': True}, {'size': 1.5},
                   {'active': 'yes'}, {'expires_at': '2030-01-01T00:00:00'}):
        assert client.put(url, headers=auth, json={**data, **change}).status_code == 422


def test_offset_expiry_is_normalized_to_utc(broker, monkeypatch):
    client, _, _, _, provision = broker
    auth = billing(monkeypatch)
    headers, _, tenant = provision()
    offset = timezone(timedelta(hours=14))
    expires = (datetime.now(timezone.utc) - timedelta(minutes=1)).astimezone(offset)
    url, data = grant_url(tenant), payload(expires_at=expires.isoformat())
    assert client.put(url, headers=auth, json=data).status_code == 200
    assert client.get('/v1/quota', headers=headers).json()['additional'] == 0
    assert client.put(url, headers=auth, json=data).status_code == 200
