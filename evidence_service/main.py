import hashlib
import hmac
import json
import os
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode, urlsplit
import httpx
from cryptography.fernet import Fernet
from fastapi import FastAPI, Depends, Header, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import create_engine, String, Integer, BigInteger, Text, DateTime, JSON, select, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker
from evidence_service.drive import Drive, DriveError
from evidence_policy import DEFAULT_QUOTA, IMAGE_LIMIT, VIDEO_LIMIT, upload_policy, sniff


class Base(DeclarativeBase):
    pass


class Tenant(Base):
    __tablename__ = 'evidence_tenant'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    quota: Mapped[int] = mapped_column(BigInteger, default=DEFAULT_QUOTA)
    image_limit: Mapped[int] = mapped_column(BigInteger, default=IMAGE_LIMIT)
    video_limit: Mapped[int] = mapped_column(BigInteger, default=VIDEO_LIMIT)
    folder: Mapped[str | None] = mapped_column(String(200))


class Installation(Base):
    __tablename__ = 'evidence_installation'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    token_digest: Mapped[str] = mapped_column(String(64), unique=True)
    enabled: Mapped[int] = mapped_column(Integer, default=1)


class Object(Base):
    __tablename__ = 'evidence_object'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    installation_id: Mapped[str] = mapped_column(String(36))
    size: Mapped[int] = mapped_column(BigInteger)
    mime: Mapped[str] = mapped_column(String(80))
    state: Mapped[str] = mapped_column(String(16), default='pending', index=True)
    file_id: Mapped[str | None] = mapped_column(String(200))
    session_secret: Mapped[str | None] = mapped_column(Text)
    verified: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class Credential(Base):
    __tablename__ = 'evidence_credential'
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    secret: Mapped[str] = mapped_column(Text)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Input(BaseModel):
    model_config = ConfigDict(extra='forbid')


class Limits(Input):
    quota: int = Field(default=DEFAULT_QUOTA, gt=0)
    image_limit: int = Field(default=IMAGE_LIMIT, gt=0, le=IMAGE_LIMIT)
    video_limit: int = Field(default=VIDEO_LIMIT, gt=0, le=VIDEO_LIMIT)


class Provision(Limits):
    tenant_id: uuid.UUID
    installation_id: uuid.UUID


class Reserve(Input):
    id: uuid.UUID
    size: int = Field(gt=0)
    mime: str


def upload_origins():
    """Operator-owned, installation-scoped browser origins; never trust request headers."""
    origins = json.loads(os.getenv('EVIDENCE_UPLOAD_ORIGINS') or '{}')
    if not isinstance(origins, dict):
        raise ValueError('EVIDENCE_UPLOAD_ORIGINS must map installation UUIDs to HTTPS origins')
    for installation, origin in origins.items():
        if str(uuid.UUID(installation)) != installation or not isinstance(origin, str):
            raise ValueError('Invalid upload origin installation')
        parsed = urlsplit(origin)
        if (parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password
                or parsed.path or parsed.query or parsed.fragment or origin != 'https://' + parsed.netloc
                or any(c.isspace() for c in origin) or '*' in origin):
            raise ValueError('Upload origin must be an exact HTTPS origin')
    return origins


def create_app(database_url=None, drive=None):
    url = database_url or os.environ.get('EVIDENCE_DATABASE_URL', 'sqlite:///evidence.sqlite')
    engine = create_engine(url, **({'connect_args': {'check_same_thread': False}} if url.startswith('sqlite') else {}))
    sessions = sessionmaker(engine, expire_on_commit=False)
    origins = upload_origins()
    app = FastAPI(title='CRCON Evidence', docs_url=None, redoc_url=None)
    app.state.sessions, app.state.engine = sessions, engine

    def cipher():
        return Fernet(os.environ['EVIDENCE_ENCRYPTION_KEY'].encode())

    def refresh():
        if os.getenv('EVIDENCE_GOOGLE_REFRESH_TOKEN'):
            return os.environ['EVIDENCE_GOOGLE_REFRESH_TOKEN']
        with sessions() as session:
            entry = session.get(Credential, 'google')
            if entry is None:
                raise DriveError('Operator Google Drive connection is not configured')
            return cipher().decrypt(entry.secret.encode()).decode()

    provider = drive or Drive(refresh)
    app.state.drive = provider

    def operator(authorization: str = Header(default='')):
        token = os.environ.get('EVIDENCE_OPERATOR_TOKEN', '')
        if len(token) < 32 or not hmac.compare_digest(authorization, 'Bearer ' + token):
            raise HTTPException(403, 'Operator access required')

    def identity(authorization: str = Header(default='')):
        if not authorization.startswith('Bearer ') or len(authorization) > 256:
            raise HTTPException(401, 'Installation authentication required')
        digest = hashlib.sha256(authorization[7:].encode()).hexdigest()
        with sessions() as session:
            instance = session.scalar(select(Installation).where(Installation.token_digest == digest, Installation.enabled == 1))
            if instance is None:
                raise HTTPException(401, 'Installation revoked or unknown')
            return instance

    def obj_for(session, object_id, identity):
        obj = session.scalar(select(Object).where(Object.id == str(object_id), Object.tenant_id == identity.tenant_id))
        if obj is None or obj.state in {'deleted', 'deleting'}:
            raise HTTPException(404, 'Evidence not found')
        return obj

    def used(session, tenant_id):
        return session.scalar(select(func.coalesce(func.sum(Object.size), 0)).where(Object.tenant_id == tenant_id, Object.state != 'deleted'))

    def verify(obj):
        current = provider.metadata(obj.file_id)
        if current.get('trashed') or int(current.get('size', -1)) != obj.size or current.get('mimeType') != obj.mime:
            raise HTTPException(409, 'Original missing or modified')
        if obj.verified and any(current.get(k) != obj.verified.get(k) for k in ('sha256Checksum', 'md5Checksum', 'headRevisionId')):
            raise HTTPException(409, 'Original changed in Drive; verification required')
        return current

    @app.exception_handler(DriveError)
    async def drive_error(request, exc):
        return JSONResponse({'detail': str(exc)}, status_code=503)

    @app.exception_handler(httpx.HTTPError)
    async def transport_error(request, exc):
        return JSONResponse({'detail': 'Drive is temporarily unavailable'}, status_code=503)

    @app.get('/healthz')
    def health():
        return {'ok': True}

    @app.post('/operator/provision', dependencies=[Depends(operator)])
    def provision(data: Provision):
        with sessions.begin() as session:
            tenant_id, instance_id = str(data.tenant_id), str(data.installation_id)
            if session.get(Installation, instance_id):
                raise HTTPException(409, 'Installation already exists')
            tenant = session.get(Tenant, tenant_id) or Tenant(id=tenant_id)
            tenant.quota, tenant.image_limit, tenant.video_limit = data.quota, data.image_limit, data.video_limit
            token = secrets.token_urlsafe(48)
            session.add(tenant)
            session.add(Installation(id=instance_id, tenant_id=tenant_id, token_digest=hashlib.sha256(token.encode()).hexdigest()))
        return {'installation_token': token, 'tenant_id': tenant_id, 'installation_id': instance_id}

    @app.delete('/operator/installations/{installation_id}', dependencies=[Depends(operator)])
    def revoke(installation_id: uuid.UUID):
        with sessions.begin() as session:
            instance = session.get(Installation, str(installation_id))
            if instance:
                instance.enabled = 0
        return {'revoked': True}

    @app.patch('/operator/tenants/{tenant_id}', dependencies=[Depends(operator)])
    def limits(tenant_id: uuid.UUID, data: Limits):
        with sessions.begin() as session:
            tenant = session.get(Tenant, str(tenant_id))
            if tenant is None:
                raise HTTPException(404)
            tenant.quota, tenant.image_limit, tenant.video_limit = data.quota, data.image_limit, data.video_limit
        return {'updated': True}

    @app.get('/operator/status', dependencies=[Depends(operator)])
    def operator_status():
        with sessions() as session:
            return {'drive_available_bytes': provider.capacity(), 'tenants': [
                {'id': t.id, 'quota': t.quota, 'used': used(session, t.id)} for t in session.scalars(select(Tenant))]}

    @app.post('/operator/oauth/start', dependencies=[Depends(operator)])
    def oauth_start():
        state = secrets.token_urlsafe(32)
        with sessions.begin() as session:
            session.add(Credential(id=hashlib.sha256(state.encode()).hexdigest(), secret='oauth_state',
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=10)))
        return {'url': 'https://accounts.google.com/o/oauth2/v2/auth?' + urlencode({
            'client_id': os.environ['EVIDENCE_GOOGLE_CLIENT_ID'], 'redirect_uri': os.environ['EVIDENCE_GOOGLE_REDIRECT_URI'],
            'response_type': 'code', 'scope': 'https://www.googleapis.com/auth/drive.file',
            'access_type': 'offline', 'prompt': 'consent', 'state': state})}

    @app.get('/operator/oauth/callback')
    def oauth_callback(state: str, code: str):
        with sessions.begin() as session:
            entry = session.get(Credential, hashlib.sha256(state.encode()).hexdigest(), with_for_update=True)
            if entry is None or entry.secret != 'oauth_state' or entry.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
                raise HTTPException(400, 'Expired authorization state')
            session.delete(entry)
        result = httpx.post('https://oauth2.googleapis.com/token', data={'code': code,
            'client_id': os.environ['EVIDENCE_GOOGLE_CLIENT_ID'], 'client_secret': os.environ['EVIDENCE_GOOGLE_CLIENT_SECRET'],
            'redirect_uri': os.environ['EVIDENCE_GOOGLE_REDIRECT_URI'], 'grant_type': 'authorization_code'}, timeout=30)
        if result.status_code != 200 or not result.json().get('refresh_token'):
            raise HTTPException(400, 'Google authorization failed; reconnect with offline consent')
        with sessions.begin() as session:
            entry = session.get(Credential, 'google') or Credential(id='google')
            entry.secret = cipher().encrypt(result.json()['refresh_token'].encode()).decode()
            session.add(entry)
        return {'connected': True}

    @app.get('/v1/quota')
    def quota(identity=Depends(identity)):
        with sessions() as session:
            tenant = session.get(Tenant, identity.tenant_id)
            return {'used': used(session, tenant.id), 'quota': tenant.quota, 'image_limit': tenant.image_limit, 'video_limit': tenant.video_limit}

    @app.post('/v1/uploads')
    def reserve(data: Reserve, identity=Depends(identity)):
        with sessions.begin() as session:
            tenant = session.scalar(select(Tenant).where(Tenant.id == identity.tenant_id).with_for_update())
            try:
                upload_policy(data.mime, data.size, tenant.image_limit, tenant.video_limit)
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from None
            obj = session.get(Object, str(data.id))
            if obj:
                if obj.tenant_id != tenant.id or obj.installation_id != identity.id:
                    raise HTTPException(404)
                if obj.size != data.size or obj.mime != data.mime or obj.state != 'pending' or not obj.session_secret:
                    raise HTTPException(409, 'Upload already finalized or needs reconciliation')
                return {'id': obj.id, 'session_url': cipher().decrypt(obj.session_secret.encode()).decode()}
            if used(session, tenant.id) + data.size > tenant.quota:
                raise HTTPException(413, 'Customer storage quota exceeded')
            # Serialize global reservations as well, across different tenants.
            guard = session.get(Credential, 'capacity_lock', with_for_update=True)
            if guard is None:
                raise HTTPException(503, 'Broker database requires initialization')
            capacity = provider.capacity()
            pending = session.scalar(select(func.coalesce(func.sum(Object.size), 0)).where(Object.state == 'pending'))
            if capacity is not None and pending + data.size > capacity:
                raise HTTPException(507, 'Central storage is full')
            if not tenant.folder:
                tenant.folder = provider.folder(tenant.id)
            obj = Object(id=str(data.id), tenant_id=tenant.id, installation_id=identity.id, size=data.size,
                mime=data.mime, state='pending', file_id=provider.allocate())
            session.add(obj)
        # Persist the remote ID/reservation before any file is created; a crash is reconcilable.
        try:
            provider.create(obj.file_id, tenant.folder, obj.id, obj.mime)
            location = provider.resume(obj.file_id, obj.mime, obj.size, origin=origins.get(identity.id))
            with sessions.begin() as session:
                record = session.get(Object, obj.id, with_for_update=True)
                if record.state != 'pending':
                    raise DriveError('Upload was cancelled')
                record.session_secret = cipher().encrypt(location.encode()).decode()
        except (DriveError, httpx.HTTPError):
            with sessions.begin() as session:
                session.get(Object, obj.id).state = 'deleting'
            raise DriveError('Upload setup failed; reserved storage will be reconciled') from None
        return {'id': obj.id, 'session_url': location}

    @app.post('/v1/uploads/{object_id}/complete')
    def complete(object_id: uuid.UUID, identity=Depends(identity)):
        with sessions.begin() as session:
            obj = obj_for(session, object_id, identity)
            # Same row lock as cancellation: no concurrent completion can resurrect a deleted original.
            obj = session.get(Object, obj.id, with_for_update=True, populate_existing=True)
            if obj.state in {'deleting', 'deleted'} or obj.installation_id != identity.id:
                raise HTTPException(404)
            current = verify(obj)
            if obj.state == 'ready':
                return obj.verified
            if not current.get('sha256Checksum') or not current.get('md5Checksum'):
                raise HTTPException(409, 'Upload incomplete')
            _, _, chunks = provider.stream(obj.file_id, 'bytes=0-63')
            try:
                prefix = next(chunks, b'')[:64]
            finally:
                chunks.close()
            if not sniff(prefix, obj.mime):
                raise HTTPException(400, 'Content does not match the selected format')
            obj.verified = {k: current.get(k) for k in ('size', 'mimeType', 'sha256Checksum', 'md5Checksum', 'headRevisionId', 'videoMediaMetadata')}
            obj.state, obj.session_secret = 'ready', None
            return obj.verified

    @app.get('/v1/files/{object_id}')
    def inspect_file(object_id: uuid.UUID, identity=Depends(identity)):
        with sessions() as session:
            obj = obj_for(session, object_id, identity)
            if obj.state != 'ready':
                raise HTTPException(409, 'Upload incomplete')
            verify(obj)
            return obj.verified

    @app.get('/v1/files/{object_id}/content')
    @app.get('/v1/files/{object_id}/thumbnail')
    def content(object_id: uuid.UUID, request: Request, identity=Depends(identity)):
        byte_range = request.headers.get('range')
        if byte_range and not re.fullmatch(r'bytes=(?:\d+-\d*|-\d+)', byte_range):
            raise HTTPException(416, 'Unsupported byte range')
        with sessions() as session:
            obj = obj_for(session, object_id, identity)
            if obj.state != 'ready':
                raise HTTPException(409, 'Upload incomplete')
            current = verify(obj)
            thumb = current.get('thumbnailLink') if request.url.path.endswith('thumbnail') else None
            if request.url.path.endswith('thumbnail') and not thumb and not obj.mime.startswith('image/'):
                raise HTTPException(404, 'Preview not available yet')
            status, headers, chunks = provider.stream(obj.file_id, byte_range, thumb)
            out = {k: headers[k] for k in ('content-range', 'content-length', 'accept-ranges') if k in headers}
            out.update({'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})
            return StreamingResponse(chunks, status_code=status, media_type='image/jpeg' if thumb else obj.mime, headers=out)

    @app.delete('/v1/files/{object_id}')
    def remove(object_id: uuid.UUID, identity=Depends(identity)):
        with sessions.begin() as session:
            obj = session.get(Object, str(object_id), with_for_update=True)
            if obj is None or obj.tenant_id != identity.tenant_id:
                raise HTTPException(404)
            if obj.state == 'deleted':
                return {'deleted': True}
            obj.state, obj.session_secret = 'deleting', None
        provider.delete(obj.file_id)
        with sessions.begin() as session:
            session.get(Object, obj.id).state = 'deleted'
        return {'deleted': True}

    @app.post('/operator/reconcile', dependencies=[Depends(operator)])
    def reconcile():
        cleaned, failed = 0, 0
        cutoff = datetime.now(timezone.utc) - timedelta(days=8)
        with sessions() as session:
            candidates = [(o.id, o.file_id) for o in session.scalars(select(Object).where(
                (Object.state == 'deleting') | ((Object.state == 'pending') & (Object.created_at < cutoff))).limit(100))]
        for object_id, file_id in candidates:
            with sessions.begin() as session:
                obj = session.get(Object, object_id, with_for_update=True)
                if obj.state == 'ready':
                    continue
                obj.state, obj.session_secret = 'deleting', None
            try:
                provider.delete(file_id)
                with sessions.begin() as session:
                    session.get(Object, object_id).state = 'deleted'
                cleaned += 1
            except (DriveError, httpx.HTTPError):
                failed += 1
        return {'cleaned': cleaned, 'failed': failed}

    return app


app = create_app()


def initialize(application=app):
    Base.metadata.create_all(application.state.engine)
    with application.state.sessions.begin() as session:
        if not session.get(Credential, 'capacity_lock'):
            session.add(Credential(id='capacity_lock', secret='lock'))


if __name__ == '__main__':
    initialize()
