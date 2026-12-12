import uuid
from unittest.mock import patch

from evidence_service.tests.test_broker import broker, reserve
from evidence_service.main import Credential


def setup(monkeypatch):
    monkeypatch.setenv('EVIDENCE_PROVISIONING_TOKEN', 'p' * 48)
    return {'Authorization': 'Bearer ' + 'p' * 48}


def test_managed_provisioning_is_idempotent_private_and_sets_upload_origin(broker, monkeypatch):
    client, app, drive, _, _ = broker
    auth = setup(monkeypatch)
    tenant, instance = str(uuid.uuid4()), str(uuid.uuid4())
    url = '/provisioning/installations/' + instance
    data = {'tenant_id': tenant, 'origin': 'https://customer.example.test'}
    first = client.post(url, headers=auth, json=data)
    assert first.status_code == 200 and first.headers['cache-control'] == 'no-store'
    assert client.post(url, headers=auth, json=data).json() == first.json()
    token = first.json()['installation_token']
    customer = {'Authorization': 'Bearer ' + token}
    assert client.get('/v1/quota', headers=customer).json()['quota'] == 1_000_000_000
    reserve(broker, customer)
    assert drive.origins[-1] == data['origin']
    with app.state.sessions() as session:
        assert token not in session.get(Credential, 'installation:' + instance).secret
    assert client.post(url, headers=auth, json={**data, 'tenant_id': str(uuid.uuid4())}).status_code == 409


def test_existing_installations_need_token_proof_and_cannot_be_reactivated(broker, monkeypatch):
    client, _, _, operator, provision = broker
    auth = setup(monkeypatch)
    customer, instance, tenant = provision(quota=2_000_000_000)
    data = {'tenant_id': tenant, 'origin': 'https://existing.example.test'}
    url = '/provisioning/installations/' + instance
    assert client.post(url, headers=auth, json=data).status_code == 409
    data['existing_installation_token'] = customer['Authorization'][7:]
    assert client.post(url, headers=auth, json=data).status_code == 200
    assert client.get('/v1/quota', headers=customer).json()['quota'] == 2_000_000_000
    client.delete('/operator/installations/' + instance, headers=operator)
    assert client.post(url, headers=auth, json=data).status_code == 409


def test_provisioning_scope_does_not_expose_files_billing_or_oauth(broker, monkeypatch):
    client, _, _, operator, provision = broker
    auth = setup(monkeypatch)
    customer, _, _ = provision()
    url = '/provisioning/installations/' + str(uuid.uuid4())
    data = {'tenant_id': str(uuid.uuid4()), 'origin': 'https://example.test'}
    for wrong in ({}, operator, customer):
        assert client.post(url, headers=wrong, json=data).status_code == 403
    assert client.get('/operator/status', headers=auth).status_code == 403
    assert client.get('/v1/quota', headers=auth).status_code == 401
    assert client.post('/operator/oauth/start', headers=auth).status_code == 403
    for origin in ('https://example.test/', 'https://user:pass@example.test', 'http://example.test', 'https://*.example.test'):
        assert client.post(url, headers=auth, json={**data, 'origin': origin}).status_code == 400
