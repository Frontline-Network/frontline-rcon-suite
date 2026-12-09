"""The disabled player record must stay inert and rights remain independent."""
import json
import os
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

os.environ.setdefault('HLL_MAINTENANCE_CONTAINER', '1')
os.environ.setdefault('RCONWEB_TEST_MODE', '1')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rconweb.rconweb.test_settings')
import django
django.setup()
import pytest
from django.test import RequestFactory
from api import auth, player_evidence as api

PROFILE = 'api.can_view_player_profile'
RIGHTS = {f'api.can_{right}_player_evidence' for right in api.RIGHTS}


@pytest.fixture
def call(monkeypatch):
    monkeypatch.setattr(auth, 'check_api_key', lambda request: None)
    monkeypatch.setattr(api, 'get_server_number', lambda: '3')
    factory = RequestFactory()
    def invoke(view, method='GET', permissions=(), payload=None, authenticated=True, csrf=False, **kwargs):
        request = factory.get('/api/player-evidence/v1/cases', {'player_id': 'player-A'}) if method == 'GET' else factory.post(
            '/api/player-evidence/v1/cases', json.dumps(payload or {}), content_type='application/json')
        request._dont_enforce_csrf_checks = not csrf
        request.user = SimpleNamespace(username='Operator', is_authenticated=authenticated, is_active=True,
            has_perm=lambda right: right in permissions, has_perms=lambda needed: set(needed).issubset(permissions))
        return view(request, **kwargs)
    return invoke


@pytest.mark.parametrize('flag', [None, 'false', '0', 'yes'])
def test_default_and_non_true_values_keep_feature_disabled(call, monkeypatch, flag):
    monkeypatch.delenv('PLAYER_EVIDENCE_ENABLED', raising=False)
    if flag is not None:
        monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', flag)
    response = call(api.capabilities, permissions=RIGHTS | {PROFILE})
    assert response.status_code == 200 and not json.loads(response.content)['enabled']
    broker = Mock(side_effect=AssertionError('Disabled feature must not call broker'))
    monkeypatch.setattr(api, 'broker', broker)
    assert call(api.cases, permissions=RIGHTS | {PROFILE}).status_code == 404
    assert call(api.cases, 'POST', RIGHTS | {PROFILE}).status_code == 404
    assert call(api.quota, permissions=RIGHTS | {PROFILE}).status_code == 404
    broker.assert_not_called()


@pytest.mark.parametrize('permissions', [set(), {PROFILE}, {'api.can_view_player_evidence'}])
def test_profile_and_evidence_view_are_both_required(call, monkeypatch, permissions):
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    assert not json.loads(call(api.capabilities, permissions=permissions).content)['enabled']
    assert call(api.cases, permissions=permissions).status_code == 403


@pytest.mark.parametrize('name,method,kwargs', [
    ('case', 'POST', {'case_id': uuid4()}), ('evidence', 'POST', {'case_id': uuid4()}),
    ('resume', 'POST', {'evidence_id': uuid4()}), ('remove', 'POST', {'evidence_id': uuid4()}),
    ('export', 'GET', {'case_id': uuid4()}),
])
def test_read_access_does_not_grant_mutation_upload_export_or_delete(call, monkeypatch, name, method, kwargs):
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    response = call(getattr(api, name), method, {PROFILE, 'api.can_view_player_evidence'}, **kwargs)
    assert response.status_code == 403


def test_enabled_read_uses_current_server_scope(call, monkeypatch):
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    listing = Mock(return_value=[])
    monkeypatch.setattr(api.store, 'list_cases', listing)
    response = call(api.cases, permissions={PROFILE, 'api.can_view_player_evidence'})
    assert response.status_code == 200 and json.loads(response.content) == []
    listing.assert_called_once_with('player-A', 3)


def test_anonymous_and_csrf_requests_are_rejected(call, monkeypatch):
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    assert call(api.capabilities, authenticated=False).status_code == 401
    assert call(api.cases, 'POST', RIGHTS | {PROFILE}, csrf=True).status_code == 403


def test_authorized_case_mutation_explicitly_crosses_the_private_case_boundary(call, monkeypatch):
    from contextlib import contextmanager
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    @contextmanager
    def session():
        yield object()
    monkeypatch.setattr(api, 'enter_session', session)
    monkeypatch.setattr(api.store, 'load_case', Mock(return_value=object()))
    monkeypatch.setattr(api.store, 'case_dict', Mock(return_value={'status': 'claimed'}))
    mutation = Mock()
    monkeypatch.setattr(api, 'mutate_incident', mutation)
    response = call(api.case, 'POST', {PROFILE, 'api.can_view_player_evidence', 'api.can_manage_player_evidence'},
        payload={'operation': 'claim', 'revision': 1}, case_id=uuid4())
    assert response.status_code == 200 and json.loads(response.content)['status'] == 'claimed'
    assert mutation.call_args.kwargs['allow_player_case'] is True


@pytest.mark.parametrize('download', [False, True])
def test_authorized_original_stream_does_not_require_live_map(call, monkeypatch, download):
    from api.tactical_privacy import TacticalPrivacyMiddleware
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    record = {'id': str(uuid4()), 'state': 'ready', 'kind': 'image', 'details': {'mime': 'image/png'}}
    monkeypatch.setattr(api.store, 'get_evidence', Mock(return_value=record))
    upstream = Mock(status_code=200, headers={'Content-Type': 'image/png'})
    upstream.iter_content.return_value = iter([b'original'])
    monkeypatch.setattr(api, 'broker', Mock(return_value=upstream))
    permissions = {PROFILE, 'api.can_view_player_evidence'}
    if download:
        permissions.add('api.can_export_player_evidence')
    # Exercise the actual API guard and middleware together, not a forged opt-in flag.
    def view(request):
        if download:
            request.GET = request.GET.copy(); request.GET['download'] = '1'
        return api.media(request, evidence_id=record['id'])
    response = call(TacticalPrivacyMiddleware(view), permissions=permissions)
    assert response.status_code == 200 and b''.join(response.streaming_content) == b'original'
    assert response['Cache-Control'] == 'private, no-store'
    assert 'api.can_view_live_map' not in permissions
    upstream.close.assert_called_once()


def test_export_stream_uses_evidence_permissions_through_privacy_middleware(call, monkeypatch):
    import io, zipfile
    from contextlib import contextmanager
    from api.tactical_privacy import TacticalPrivacyMiddleware
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    record = {'id': str(uuid4()), 'reason': 'System test', 'case_details': {'title': 'System test'}, 'evidence': []}
    @contextmanager
    def session():
        yield object()
    monkeypatch.setattr(api, 'enter_session', session)
    monkeypatch.setattr(api.store, 'load_case', Mock(return_value=object()))
    monkeypatch.setattr(api.store, 'case_dict', Mock(return_value=record))
    monkeypatch.setattr(api.store, 'event', Mock())
    response = call(TacticalPrivacyMiddleware(lambda request: api.export(request, case_id=record['id'])),
        permissions={PROFILE, 'api.can_export_player_evidence'})
    assert response.status_code == 200
    with zipfile.ZipFile(io.BytesIO(b''.join(response.streaming_content))) as zipped:
        assert json.loads(zipped.read('manifest.json'))['id'] == record['id']
    assert response['Cache-Control'] == 'private, no-store'


def test_unknown_streams_stay_blocked_and_close_upstream(call):
    from django.http import StreamingHttpResponse
    from api.tactical_privacy import TacticalPrivacyMiddleware
    stream = StreamingHttpResponse(iter([b'positions must not leak']))
    response = call(TacticalPrivacyMiddleware(lambda request: stream), permissions=RIGHTS | {PROFILE})
    assert response.status_code == 403 and stream.closed


def test_missing_view_right_cannot_mark_original_as_authorized(call, monkeypatch):
    from api.tactical_privacy import TacticalPrivacyMiddleware
    monkeypatch.setenv('PLAYER_EVIDENCE_ENABLED', 'true')
    upstream = Mock(side_effect=AssertionError('Unauthorized request must not reach storage'))
    monkeypatch.setattr(api, 'broker', upstream)
    response = call(TacticalPrivacyMiddleware(lambda request: api.media(request, evidence_id=uuid4())), permissions={PROFILE})
    assert response.status_code == 403
    assert not getattr(response, '_authorized_player_evidence_stream', False)
    upstream.assert_not_called()
