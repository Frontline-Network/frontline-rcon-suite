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
from pydantic import BaseModel, ConfigDict, Field, AwareDatetime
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


class StorageGrant(Base):
    __tablename__ = 'evidence_storage_grant'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(String(36), index=True)
    revision: Mapped[int] = mapped_column(BigInteger)
    size: Mapped[int] = mapped_column(BigInteger)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    active: Mapped[int] = mapped_column(Integer)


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
    quota: int = Field(default=DEFAULT_QUOTA, gt=0, le=9_000_000_000_000_000)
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


class Grant(Input):
    revision: int = Field(strict=True, gt=0, le=9_000_000_000_000_000)
    size: int = Field(strict=True, ge=0, le=1_000_000_000_000_000)
    expires_at: AwareDatetime
    active: bool = Field(strict=True)


class ManagedInstallation(Input):
    tenant_id: uuid.UUID
    origin: str = Field(strict=True, max_length=2048)
    existing_installation_token: str | None = Field(default=None, min_length=32, max_length=256)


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

    def billing(authorization: str = Header(default='')):
        token = os.environ.get('EVIDENCE_BILLING_TOKEN', '')
        if len(token) < 32 or not hmac.compare_digest(authorization, 'Bearer ' + token):
            raise HTTPException(403, 'Billing access required')

    def provisioning(authorization: str = Header(default='')):
        token = os.environ.get('EVIDENCE_PROVISIONING_TOKEN', '')
        if len(token) < 32 or not hmac.compare_digest(authorization, 'Bearer ' + token):
            raise HTTPException(403, 'Provisioning access required')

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

    def allowance(session, tenant):
        extra = session.scalar(select(func.coalesce(func.sum(StorageGrant.size), 0)).where(
            StorageGrant.tenant_id == tenant.id, StorageGrant.active == 1,
            StorageGrant.expires_at > datetime.now(timezone.utc)))
        usage = used(session, tenant.id)
        total = tenant.quota + extra
        return {'used': usage, 'quota': total, 'included': tenant.quota, 'additional': extra,
                'available': max(0, total - usage),
                'purchase_enabled': os.getenv('EVIDENCE_STORAGE_PURCHASE_ENABLED', '').lower() in {'1', 'true', 'yes'},
                'image_limit': tenant.image_limit, 'video_limit': tenant.video_limit}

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
            tenant = session.get(Tenant, tenant_id, with_for_update=True)
            if tenant is None:
                tenant = Tenant(id=tenant_id, quota=data.quota, image_limit=data.image_limit, video_limit=data.video_limit)
            else:
                for key, value in data.model_dump(include={'quota', 'image_limit', 'video_limit'}, exclude_unset=True).items():
                    setattr(tenant, key, value)
            token = secrets.token_urlsafe(48)
            session.add(tenant)
            session.add(Installation(id=instance_id, tenant_id=tenant_id, token_digest=hashlib.sha256(token.encode()).hexdigest()))
        return {'installation_token': token, 'tenant_id': tenant_id, 'installation_id': instance_id}

    @app.post('/provisioning/installations/{installation_id}', dependencies=[Depends(provisioning)])
    def managed_installation(installation_id: uuid.UUID, data: ManagedInstallation):
        instance_id, tenant_id = str(installation_id), str(data.tenant_id)
        # Reuse the same strict, operator-owned origin policy as existing installs.
        parsed = urlsplit(data.origin)
        if (parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password
                or parsed.path or parsed.query or parsed.fragment or data.origin != 'https://' + parsed.netloc
                or any(c.isspace() for c in data.origin) or '*' in data.origin):
            raise HTTPException(400, 'Upload origin must be an exact HTTPS origin')
        with sessions.begin() as session:
            if session.get(Credential, 'provisioning_lock', with_for_update=True) is None:
                raise HTTPException(503, 'Broker database requires initialization')
            tenant = session.get(Tenant, tenant_id, with_for_update=True)
            if tenant is None:
                tenant = Tenant(id=tenant_id)
                session.add(tenant)
            instance = session.get(Installation, instance_id)
            saved = session.get(Credential, 'installation:' + instance_id)
            if instance is not None:
                if instance.tenant_id != tenant_id or not instance.enabled:
                    raise HTTPException(409, 'Installation cannot be reassigned or reactivated')
                if saved is not None:
                    token = cipher().decrypt(saved.secret.encode()).decode()
                else:
                    token = data.existing_installation_token or ''
                    if not hmac.compare_digest(hashlib.sha256(token.encode()).hexdigest(), instance.token_digest):
                        raise HTTPException(409, 'Existing installation proof required')
            else:
                token = secrets.token_urlsafe(48)
                session.add(Installation(id=instance_id, tenant_id=tenant_id,
                    token_digest=hashlib.sha256(token.encode()).hexdigest()))
            if saved is None:
                session.add(Credential(id='installation:' + instance_id,
                    secret=cipher().encrypt(token.encode()).decode()))
            origin = session.get(Credential, 'origin:' + instance_id) or Credential(id='origin:' + instance_id)
            origin.secret = data.origin
            session.add(origin)
        return JSONResponse({'installation_token': token, 'tenant_id': tenant_id, 'installation_id': instance_id},
                            headers={'Cache-Control': 'no-store'})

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
            tenant = session.get(Tenant, str(tenant_id), with_for_update=True)
            if tenant is None:
                raise HTTPException(404)
            for key, value in data.model_dump(exclude_unset=True).items():
                setattr(tenant, key, value)
        return {'updated': True}

    @app.get('/operator/status', dependencies=[Depends(operator)])
    def operator_status():
        with sessions() as session:
            return {'drive_available_bytes': provider.capacity(), 'tenants': [
                {'id': t.id, **allowance(session, t)} for t in session.scalars(select(Tenant))]}

    @app.get('/billing/tenants/{tenant_id}/quota', dependencies=[Depends(billing)])
    def billing_quota(tenant_id: uuid.UUID):
        with sessions() as session:
            tenant = session.get(Tenant, str(tenant_id))
            if tenant is None:
                raise HTTPException(404)
            return allowance(session, tenant)

    @app.put('/billing/tenants/{tenant_id}/grants/{grant_id}', dependencies=[Depends(billing)])
    def storage_grant(tenant_id: uuid.UUID, grant_id: uuid.UUID, data: Grant):
        data.expires_at = data.expires_at.astimezone(timezone.utc)
        with sessions.begin() as session:
            tenant = session.get(Tenant, str(tenant_id), with_for_update=True)
            if tenant is None:
                raise HTTPException(404)
            grant = session.get(StorageGrant, str(grant_id))
            if grant is not None:
                if grant.tenant_id != tenant.id:
                    raise HTTPException(409, 'Grant belongs to another customer')
                expiry = grant.expires_at.replace(tzinfo=timezone.utc) if grant.expires_at.tzinfo is None else grant.expires_at
                same = (grant.size == data.size and bool(grant.active) == data.active and expiry == data.expires_at)
                if data.revision < grant.revision or (data.revision == grant.revision and not same):
                    raise HTTPException(409, 'Stale billing revision')
            else:
                grant = StorageGrant(id=str(grant_id), tenant_id=tenant.id)
                session.add(grant)
            grant.revision, grant.size = data.revision, data.size
            grant.expires_at, grant.active = data.expires_at, int(data.active)
        return {'updated': True}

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
            return allowance(session, tenant)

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
            if data.size > allowance(session, tenant)['available']:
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
            stored_origin = session.get(Credential, 'origin:' + identity.id)
            upload_origin = stored_origin.secret if stored_origin else origins.get(identity.id)
        # Persist the remote ID/reservation before any file is created; a crash is reconcilable.
        try:
            provider.create(obj.file_id, tenant.folder, obj.id, obj.mime)
            location = provider.resume(obj.file_id, obj.mime, obj.size, origin=upload_origin)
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
        for key in ('capacity_lock', 'provisioning_lock'):
            if not session.get(Credential, key):
                session.add(Credential(id=key, secret='lock'))


if __name__ == '__main__':
    initialize()
