"""Authenticated case API. All media is streamed; no upload files touch CRCON disk."""
import functools
import html
import io
import json
import os
import uuid
import zipfile
from urllib.parse import urlsplit

import requests
from django.http import JsonResponse, StreamingHttpResponse, HttpResponse
from django.urls import path
from django.views.decorators.csrf import csrf_protect
from sqlalchemy import select

from .auth import login_required
from rcon import player_evidence as store
from rcon.admin_incidents import mutate_incident, IncidentConflict, InvalidIncidentTransition
from rcon.models import PlayerID, AdminIncident, enter_session
from evidence_policy import upload_policy, text
from rcon.utils import get_server_number

RIGHTS = ('view', 'manage', 'upload', 'export', 'delete')


def enabled():
    return os.getenv('PLAYER_EVIDENCE_ENABLED', 'false').lower() == 'true'


def permission(user, right):
    return user.has_perm('api.can_' + right + '_player_evidence')


def endpoint(methods, right='view'):
    def decorate(fn):
        @login_required()
        @csrf_protect
        @functools.wraps(fn)
        def guarded(request, **kwargs):
            if request.method not in methods:
                return JsonResponse({'error': 'Method not allowed'}, status=405)
            if not enabled():
                return JsonResponse({'error': 'Player evidence is not enabled'}, status=404)
            if not request.user.has_perm('api.can_view_player_profile') or not permission(request.user, right):
                return JsonResponse({'error': 'Permission required'}, status=403)
            try:
                result = fn(request, int(get_server_number()), **kwargs)
                if isinstance(result, StreamingHttpResponse):
                    # This endpoint has enforced profile and operation-specific evidence rights.
                    result._authorized_player_evidence_stream = True
                if isinstance(result, (HttpResponse, StreamingHttpResponse)):
                    result['Cache-Control'] = 'private, no-store'
                    return result
                return JsonResponse(result, safe=not isinstance(result, list), json_dumps_params={'default': str})
            except (ValueError, KeyError, TypeError) as exc:
                return JsonResponse({'error': str(exc)}, status=400)
            except LookupError as exc:
                return JsonResponse({'error': str(exc)}, status=404)
            except (RuntimeError, IncidentConflict, InvalidIncidentTransition) as exc:
                return JsonResponse({'error': str(exc)}, status=409)
            except requests.RequestException:
                return JsonResponse({'error': 'Der Beweisspeicher ist vorübergehend nicht erreichbar.'}, status=503)
            except BrokerError as exc:
                return JsonResponse({'error': exc.message}, status=exc.status)
        return guarded
    return decorate


def body(request):
    if len(request.body) > 100_000:
        raise ValueError('Request is too large')
    value = json.loads(request.body or '{}')
    if not isinstance(value, dict):
        raise ValueError('Expected a JSON object')
    return value


class BrokerError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def broker(method, path, *, payload=None, stream=False, byte_range=None):
    base = os.getenv('EVIDENCE_SERVICE_URL', '').rstrip('/')
    parsed = urlsplit(base)
    if (parsed.scheme != 'https' and not (os.getenv('DEBUG') == '1' and parsed.hostname in {'localhost', '127.0.0.1'})) or not parsed.hostname or parsed.username or parsed.query:
        raise BrokerError(503, 'Der zentrale Beweisspeicher ist noch nicht eingerichtet.')
    token = os.getenv('EVIDENCE_INSTALLATION_TOKEN')
    if not token:
        raise BrokerError(503, 'Der Beweisspeicher ist für diese Installation noch nicht aktiviert.')
    headers = {'Authorization': 'Bearer ' + token}
    if byte_range:
        headers['Range'] = byte_range
    result = requests.request(method, base + '/v1/' + path, json=payload, headers=headers,
        stream=stream, timeout=(10, 60), allow_redirects=False)
    if result.status_code not in {200, 201, 204, 206}:
        status = result.status_code if result.status_code in {400, 404, 409, 413, 416, 503, 507} else 503
        messages = {413: 'Das Speicherkontingent ist ausgeschöpft.', 409: 'Das Original ist unvollständig, verändert oder nicht mehr verfügbar.',
            404: 'Der Beleg ist nicht verfügbar.', 507: 'Der zentrale Speicher ist voll.'}
        result.close()
        raise BrokerError(status, messages.get(status, 'Die Speicheranfrage konnte nicht abgeschlossen werden.'))
    if stream:
        return result
    try:
        return result.json() if result.content else {}
    finally:
        result.close()


@login_required()
def capabilities(request):
    rights = {r: permission(request.user, r) for r in RIGHTS}
    return JsonResponse({'configured': enabled(), 'enabled': enabled() and request.user.has_perm('api.can_view_player_profile') and rights['view'], 'permissions': rights})


@endpoint(['GET', 'POST'])
def cases(request, server):
    player_id = text(request.GET.get('player_id'), 100, True)
    if request.method == 'GET':
        return store.list_cases(player_id, server)
    if not permission(request.user, 'manage'):
        return JsonResponse({'error': 'Permission required'}, status=403)
    with enter_session() as session:
        player = session.scalar(select(PlayerID).where(PlayerID.player_id == player_id))
        if player is None:
            raise LookupError('Player not found')
        name = player.names[0].name if player.names else player_id
    return store.create_case(player_id, name, server, request.user.username, body(request))


@endpoint(['GET', 'POST'])
def case(request, server, case_id):
    if request.method == 'POST' and not permission(request.user, 'manage'):
        return JsonResponse({'error': 'Permission required'}, status=403)
    with enter_session() as session:
        current = store.load_case(session, str(case_id), server)
        if request.method == 'GET':
            return store.case_dict(session, current)
    payload = body(request)
    if payload.get('operation') in {'claim', 'unclaim', 'resolved', 'dismissed', 'reopen', 'reassign'}:
        if payload['operation'] in {'resolved', 'dismissed'}:
            text(payload.get('text'), 2000, True)
        if payload['operation'] == 'reassign' and not request.user.has_perm('api.can_reassign_admin_incidents'):
            return JsonResponse({'error': 'Reassignment permission required'}, status=403)
        # Existing incident rules preserve ownership and revision conflict handling.
        mutate_incident(str(case_id), actor=request.user.username, expected_revision=int(payload['revision']),
            operation=payload['operation'], payload=payload, allow_player_case=True)
        with enter_session() as session:
            return store.case_dict(session, store.load_case(session, str(case_id), server))
    return store.update_case(str(case_id), server, request.user.username, payload)


@endpoint(['POST'], 'upload')
def evidence(request, server, case_id):
    payload = body(request)
    if payload.get('kind') == 'log':
        if not request.user.has_perm('api.can_view_historical_logs'):
            return JsonResponse({'error': 'Log access required'}, status=403)
        return store.snapshot_logs(str(case_id), server, request.user.username, payload.get('log_ids'))
    if payload.get('kind') == 'link':
        return store.add_evidence(str(case_id), server, request.user.username, payload)
    kind = upload_policy(payload.get('mime'), payload.get('size'))
    record = store.add_evidence(str(case_id), server, request.user.username,
        {**payload, 'kind': kind}, state='pending')
    # Local record survives a broker timeout; the resume endpoint retries the same remote ID.
    with enter_session() as session:
        row = session.get(store.PlayerEvidence, record['id'])
        row.details = {**row.details, 'mime': payload['mime'], 'size': payload['size'],
            'original_filename': text(payload.get('original_filename', record['details']['title']), 255)}
    try:
        result = broker('POST', 'uploads', payload={'id': record['id'], 'mime': payload['mime'], 'size': payload['size']})
    except (BrokerError, requests.RequestException) as exc:
        return JsonResponse({'error': exc.message if isinstance(exc, BrokerError) else 'Beweisspeicher nicht erreichbar.',
            'evidence_id': record['id']}, status=exc.status if isinstance(exc, BrokerError) else 503)
    return {**record, **result}


@endpoint(['POST'], 'upload')
def resume(request, server, evidence_id):
    record = store.get_evidence(str(evidence_id), server)
    if record['state'] != 'pending':
        raise ValueError('Only pending uploads may be resumed')
    return broker('POST', 'uploads', payload={'id': record['id'], 'mime': record['details']['mime'], 'size': record['details']['size']})


@endpoint(['POST'], 'upload')
def complete(request, server, evidence_id):
    record = store.get_evidence(str(evidence_id), server)
    if record['state'] == 'deleted' or record['kind'] not in {'image', 'video'}:
        raise ValueError('This evidence cannot be completed')
    result = broker('POST', 'uploads/' + record['id'] + '/complete')
    if record['state'] == 'ready':
        return record
    return store.change_evidence(record['id'], server, request.user.username, metadata=result)


@endpoint(['POST'], 'delete')
def remove(request, server, evidence_id):
    record = store.get_evidence(str(evidence_id), server)
    reason = text(body(request).get('reason'), 2000, True)
    # Hide locally immediately; if Drive is unavailable, the operator reconciles cleanup.
    if record['state'] != 'deleted':
        store.change_evidence(record['id'], server, request.user.username, deletion_reason=reason)
    if record['kind'] in {'image', 'video'}:
        try:
            broker('DELETE', 'files/' + record['id'])
        except (BrokerError, requests.RequestException) as exc:
            if not isinstance(exc, BrokerError) or exc.status != 404:
                return JsonResponse({'deleted': True, 'cleanup_pending': True}, status=202)
        store.cleanup_complete(record['id'])
    return {'deleted': True}


@endpoint(['GET'])
def media(request, server, evidence_id, variant='content'):
    record = store.get_evidence(str(evidence_id), server)
    if record['state'] != 'ready' or record['kind'] not in {'image', 'video'}:
        raise LookupError('Evidence is not available')
    if request.GET.get('download') and not permission(request.user, 'export'):
        return JsonResponse({'error': 'Export permission required'}, status=403)
    result = broker('GET', 'files/' + record['id'] + '/' + variant, stream=True, byte_range=request.headers.get('Range'))
    def chunks():
        try:
            yield from result.iter_content(65536)
        finally:
            result.close()
    response = StreamingHttpResponse(chunks(), status=result.status_code, content_type=result.headers.get('Content-Type', 'application/octet-stream'))
    for key in ('Content-Range', 'Content-Length', 'Accept-Ranges'):
        if key in result.headers:
            response[key] = result.headers[key]
    response['X-Content-Type-Options'] = 'nosniff'
    if request.GET.get('download'):
        response['Content-Disposition'] = 'attachment; filename="' + record['id'] + extension(record) + '"'
    return response


@endpoint(['GET'])
def quota(request, server):
    return broker('GET', 'quota')


@endpoint(['GET'])
def logs(request, server):
    if not request.user.has_perm('api.can_view_historical_logs'):
        return JsonResponse({'error': 'Log access required'}, status=403)
    return store.log_candidates(text(request.GET.get('player_id'), 100, True), server)


def report_html(case):
    manifest = json.dumps(case, default=str, ensure_ascii=False, indent=2)
    return ('<!doctype html><meta charset="utf-8"><title>CRCON Fallakte</title>'
        '<style>body{font:16px system-ui;max-width:1000px;margin:40px auto}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>'
        '<h1>' + html.escape((case.get('case_details') or {}).get('title', case['reason'])) + '</h1><pre>' + html.escape(manifest) + '</pre>').encode()


def extension(record):
    return {'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp',
        'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov'}.get(
        record['details'].get('mimeType') or record['details'].get('mime'), '')


@endpoint(['GET'], 'export')
def export(request, server, case_id):
    with enter_session() as session:
        record = store.load_case(session, str(case_id), server)
        case = store.case_dict(session, record)
        store.event(record, request.user.username, 'case_exported', {})
    if request.GET.get('format') == 'html':
        return HttpResponse(report_html(case), content_type='text/html; charset=utf-8')
    files = [e for e in case['evidence'] if e['state'] == 'ready' and e['kind'] in {'image', 'video'}]
    for entry in files:
        broker('GET', 'files/' + entry['id'])  # Refuse an apparently complete archive with missing originals.

    class Sink(io.RawIOBase):
        def __init__(self):
            self.buffer = bytearray()
        def writable(self):
            return True
        def write(self, data):
            self.buffer.extend(data)
            return len(data)
        def take(self):
            data = bytes(self.buffer)
            self.buffer.clear()
            return data

    def archive():
        sink = Sink()
        with zipfile.ZipFile(sink, 'w', compression=zipfile.ZIP_STORED) as zipped:
            zipped.writestr('manifest.json', json.dumps(case, default=str, ensure_ascii=False))
            zipped.writestr('report.html', report_html(case))
            yield sink.take()
            for entry in files:
                result = broker('GET', 'files/' + entry['id'] + '/content', stream=True)
                try:
                    with zipped.open('originals/' + entry['id'] + extension(entry), 'w', force_zip64=True) as target:
                        for chunk in result.iter_content(65536):
                            target.write(chunk)
                            yield sink.take()
                finally:
                    result.close()
                yield sink.take()
        yield sink.take()
    response = StreamingHttpResponse(archive(), content_type='application/zip')
    response['Content-Disposition'] = 'attachment; filename="case-' + str(case_id) + '.zip"'
    return response


urlpatterns = [
    path('capabilities', capabilities), path('cases', cases), path('quota', quota), path('logs', logs),
    path('cases/<uuid:case_id>', case), path('cases/<uuid:case_id>/evidence', evidence),
    path('cases/<uuid:case_id>/export', export), path('evidence/<uuid:evidence_id>/complete', complete),
    path('evidence/<uuid:evidence_id>/resume', resume), path('evidence/<uuid:evidence_id>/remove', remove),
    path('evidence/<uuid:evidence_id>/content', media),
    path('evidence/<uuid:evidence_id>/thumbnail', media, {'variant': 'thumbnail'}),
]
