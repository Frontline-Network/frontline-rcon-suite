import os
os.environ.setdefault('SERVER_NUMBER', '3')
os.environ.setdefault('LOGGING_FILENAME', os.devnull)
os.environ.setdefault('HLL_MAINTENANCE_CONTAINER', '1')
os.environ.setdefault('DEBUG', '1')

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import uuid
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from rcon import player_evidence as store
from rcon import admin_incidents
from rcon.models import AdminIncident, AdminIncidentSubject, AdminIncidentEvent, PlayerID, PlayerName, PlayersAction, LogLine


@pytest.fixture
def database(tmp_path, monkeypatch):
    engine = create_engine('sqlite:///' + str(tmp_path / 'cases.sqlite'))
    for model in (PlayerID, PlayerName, PlayersAction, LogLine, AdminIncident, AdminIncidentSubject, AdminIncidentEvent, store.PlayerEvidence):
        model.__table__.create(engine)
    sessions = sessionmaker(engine, expire_on_commit=False)
    @contextmanager
    def enter():
        with sessions.begin() as s:
            yield s
    monkeypatch.setattr(store, 'enter_session', enter)
    monkeypatch.setattr(admin_incidents, 'enter_session', enter)
    with enter() as s:
        a = PlayerID(player_id='player-A'); b = PlayerID(player_id='player-B')
        s.add_all([a,b]); s.flush()
        s.add_all([PlayerName(player_id_id=a.id, name='Player A'), PlayerName(player_id_id=b.id,name='Player B')])
        s.add_all([LogLine(id=1, player1_player_id=a.id, server='3', raw='original <chat>', content='chat', type='CHAT', weapon='', event_time=datetime(2026,11,15,12)),
            LogLine(id=2,player1_player_id=b.id,server='3',raw='other player',content='',type='CHAT',weapon='',event_time=datetime(2026,11,15,13)),
            LogLine(id=3,player1_player_id=a.id,server='4',raw='other server',content='',type='CHAT',weapon='',event_time=datetime(2026,11,15,14))])
    return enter


def create_case(server=3):
    return store.create_case('player-A', 'Player A', server, 'Admin', {'title':'Review name','category':'name','occurred_at':'2026-11-15T12:00:00Z'})


def test_case_lifecycle_revision_conflicts_and_retention(database):
    case = create_case()
    edited = store.update_case(case['id'],3,'Admin',{'revision':case['revision'],'operation':'note','text':'Review in progress'})
    assert edited['revision'] > case['revision']
    with pytest.raises(RuntimeError):
        store.update_case(case['id'],3,'Other',{'revision':case['revision'],'operation':'note','text':'stale'})
    admin_incidents.mutate_incident(case['id'], actor='Admin', expected_revision=edited['revision'],operation='resolved',payload={'text':'Evidence reviewed'},allow_player_case=True)
    with database() as s:
        original=s.get(AdminIncident,case['id']); original.updated_at=datetime.now(timezone.utc)-timedelta(days=500)
        s.add(AdminIncident(server_number=3,source='manual',status='new',reason='ephemeral',revision=1,updated_at=original.updated_at))
    assert admin_incidents.purge_old_incidents(90) == 1
    assert store.list_cases('player-A',3)[0]['status'] == 'resolved'


def test_server_scope_blocks_case_and_evidence_access(database):
    case=create_case()
    evidence=store.add_evidence(case['id'],3,'Admin',{'kind':'link','title':'Clip','url':'https://youtu.be/Abcdefgh_12'})
    assert store.list_cases('player-A',4) == []
    assert store.list_cases('player-B',3) == []
    with pytest.raises(LookupError): store.get_evidence(evidence['id'],4)
    with pytest.raises(LookupError): store.update_case(case['id'],4,'Admin',{'revision':case['revision'],'operation':'note','text':'no'})


@pytest.mark.parametrize('bad_url', ['http://example.org','javascript:alert(1)','https://user:secret@example.com'])
def test_external_links_are_validated(database,bad_url):
    case=create_case()
    with pytest.raises(ValueError):
        store.add_evidence(case['id'],3,'Admin',{'kind':'link','title':'Link','url':bad_url})


def test_snapshot_is_from_database_survives_log_deletion_and_rejects_other_sources(database):
    case=create_case()
    for ids in ([2],[3],[1,2],[]):
        with pytest.raises(ValueError): store.snapshot_logs(case['id'],3,'Admin',ids)
    evidence=store.snapshot_logs(case['id'],3,'Admin',[1])
    assert evidence['details']['lines'][0]['raw'] == 'original <chat>'
    assert evidence['details']['lines'][0]['event_time'].endswith('+00:00')
    with database() as s: s.delete(s.get(LogLine,1))
    assert store.get_evidence(evidence['id'],3)['details']['lines'][0]['raw'] == 'original <chat>'


def test_deletion_is_audited_and_cannot_be_overwritten(database):
    case=create_case()
    evidence=store.add_evidence(case['id'],3,'Admin',{'kind':'link','title':'Clip','url':'https://example.org/clip'})
    with pytest.raises(ValueError): store.change_evidence(evidence['id'],3,'Admin',deletion_reason='')
    store.change_evidence(evidence['id'],3,'Admin',deletion_reason='Duplicate evidence')
    result=store.list_cases('player-A',3)[0]
    assert result['evidence'][0]['state'] == 'deleted'
    assert result['events'][-1]['payload']['reason'] == 'Duplicate evidence'
    with pytest.raises(ValueError): store.change_evidence(evidence['id'],3,'Admin',metadata={'state':'ready'})


def test_action_reference_requires_receipt_for_same_player(database):
    case=create_case()
    with database() as s:
        player=s.scalar(select(PlayerID).where(PlayerID.player_id=='player-A'))
        s.add(PlayersAction(id=42,player_id_id=player.id,action_type='KICK',reason='reviewed',by='Admin'))
    result=store.update_case(case['id'],3,'Admin',{'revision':case['revision'],'operation':'action_reference','action_id':42})
    assert result['events'][-1]['payload']['action']['id'] == 42


@pytest.mark.parametrize('value', ['2026-11-15T12:00:00', 'nonsense'])
def test_occurrence_requires_unambiguous_time_zone(database,value):
    with pytest.raises(ValueError): store.create_case('player-A','Player A',3,'Admin',{'title':'test','occurred_at':value})


def test_permanent_case_is_hidden_from_legacy_read_delta_and_mutations(database):
    case = create_case()
    assert admin_incidents.list_incidents() == []
    changes, cursor = admin_incidents.list_incident_changes(0)
    assert changes == [] and cursor > 0
    with pytest.raises(admin_incidents.IncidentNotFound):
        admin_incidents.get_incident(case['id'])
    for action in ('claim', 'resolved'):
        with pytest.raises(admin_incidents.IncidentNotFound):
            admin_incidents.mutate_incident(case['id'], actor='Other', expected_revision=case['revision'], operation=action)
    claimed = admin_incidents.mutate_incident(case['id'], actor='Admin', expected_revision=case['revision'],
        operation='claim', idempotency_key='private-claim', allow_player_case=True)
    assert claimed['status'] == 'claimed'
    with pytest.raises(admin_incidents.IncidentNotFound):
        admin_incidents.mutate_incident(case['id'], actor='Admin', expected_revision=case['revision'],
            operation='claim', idempotency_key='private-claim')
    with pytest.raises(admin_incidents.IncidentNotFound):
        admin_incidents.mutate_incident_subject(case['id'], actor='Admin', expected_revision=claimed['revision'],
            operation='add', payload={}, idempotency_key='private-subject')
    with pytest.raises(admin_incidents.IncidentNotFound):
        admin_incidents.reserve_incident_action(case['id'], actor='Admin',
            action='message', arguments={}, idempotency_key='private-action')


def test_adopting_report_releases_deduplication_without_losing_private_history(database):
    request = dict(server_number=3, source='manual', reason='Synthetic report', actor='Admin', target_id='player-A',
        subjects=[{'kind': 'player', 'state': 'confirmed', 'player_id': 'player-A', 'display_name': 'Player A', 'is_primary': True}])
    report, created = admin_incidents.create_incident(**request)
    assert created and admin_incidents.get_incident(report['id'])['id'] == report['id']
    store.update_case(report['id'], 3, 'Admin', {'revision': report['revision'], 'operation': 'promote'})
    with database() as session:
        assert session.get(AdminIncident, report['id']).dedupe_key is None
    repeated, created = admin_incidents.create_incident(**request)
    assert created and repeated['id'] != report['id']
    assert [row['id'] for row in admin_incidents.list_incidents()] == [repeated['id']]
    assert len(store.list_cases('player-A', 3)) == 2


def test_private_case_events_never_enter_discord_or_mobile_outboxes(database, monkeypatch):
    import django
    from types import SimpleNamespace
    from unittest.mock import Mock
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'rconweb.rconweb.test_settings')
    django.setup()
    from api.management.commands import discord_report_worker as discord, mobile_push_worker as mobile
    from rcon.models import AdminIncidentDiscordDelivery, AdminIncidentPushDelivery, ModerationAnalysisRecord
    case = create_case()
    store.update_case(case['id'], 3, 'Admin', {'revision': case['revision'], 'operation': 'note', 'text': 'Private synthetic note'})
    with database() as session:
        for model in (AdminIncidentDiscordDelivery, AdminIncidentPushDelivery, ModerationAnalysisRecord):
            model.__table__.create(session.get_bind())
    from sqlalchemy.orm import Session
    with database() as session:
        engine = session.get_bind()
    @contextmanager
    def worker_database():
        with Session(engine, expire_on_commit=False) as session:
            try:
                yield session
                session.commit()
            except BaseException:
                session.rollback()
                raise
    monkeypatch.setattr(discord, 'enter_session', worker_database)
    monkeypatch.setattr(mobile, 'enter_session', worker_database)
    monkeypatch.setattr(discord, 'discord_reports_enabled', lambda: True)
    monkeypatch.setattr(discord, 'decrypt_capability', lambda value: 'synthetic-capability')
    manager = Mock()
    manager.filter.return_value.first.return_value = SimpleNamespace(service_url='https://example.invalid',
        outbound_capability_ciphertext='fixture', delivery_started_at=datetime(2000, 1, 1, tzinfo=timezone.utc),
        installation_id=uuid.uuid4(), policy={}, ai_config={}, language='de', moderator_role_ids=[], allowed_actions=[])
    monkeypatch.setattr(discord, 'DiscordReportIntegration', SimpleNamespace(objects=manager))
    command = discord.Command()
    command._http = Mock()
    assert command._deliver_batch(deliver_moderation=False) == 0
    command._http.post.assert_not_called()
    # No event payload query on the next idle poll.
    with worker_database() as session:
        integration = manager.filter.return_value.first.return_value
        args = (integration.installation_id, integration.delivery_started_at, datetime.now(timezone.utc))
        spy = Mock(wraps=session)
        assert command._pending_events(spy, *args) == []
        assert spy.execute.call_count == 1
    device = SimpleNamespace(id=uuid.uuid4(), created_at=datetime(2000, 1, 1, tzinfo=timezone.utc))
    assert mobile.Command._load_pending_events([device]) == [(device, [])]

    # Ordinary reports continue to use both delivery paths.
    report, _ = admin_incidents.create_incident(server_number=3, source='manual', reason='Public synthetic report', actor='Admin')
    pending = mobile.Command._load_pending_events([device])
    assert {row['incident_id'] for row in pending[0][1]} == {report['id']}
    from rcon.types import GameEnum
    monkeypatch.setattr(discord, '_server_label', lambda server: ('Synthetic', GameEnum.HLL_WW2))
    assert command._deliver_batch(deliver_moderation=False) == 1
    command._http.post.assert_called_once()
    payload = command._http.post.call_args.kwargs['json']
    assert payload['incident_id'] == report['id']

    # Reconciliation must recover late visibility and due retries even
    # without a new maximum event ID. A changed installation also resets it.
    with worker_database() as session:
        receipt = session.query(AdminIncidentDiscordDelivery).one()
        receipt.delivered_at = None
        receipt.next_attempt_at = args[2] + timedelta(seconds=10)
        session.flush()
        assert command._pending_events(session, *args) == []
        due = args[2] + timedelta(seconds=11)
        assert len(command._pending_events(session, *args[:2], due)) == 1
        assert command._pending_events(session, *args) == []
        session.delete(receipt)
        session.flush()
        assert command._pending_events(session, *args) == []
        assert len(command._pending_events(session, uuid.uuid4(), *args[1:])) == 1
        command._idle_events = (args[:2], session.query(AdminIncidentEvent).order_by(
            AdminIncidentEvent.id.desc()).first().id, 0)
        assert len(command._pending_events(session, *args)) == 1
    assert case['id'] not in str(payload) and 'Private synthetic note' not in str(payload)


@pytest.mark.parametrize('status', ['queued', 'sending'])
def test_adopting_report_cancels_pending_automation_but_refuses_a_send_in_progress(database, status):
    report, _ = admin_incidents.create_incident(server_number=3, source='manual', reason='Public fixture', actor='Admin')
    with database() as session:
        case = session.get(AdminIncident, report['id'])
        case.events.append(AdminIncidentEvent(actor='system:report-admin', event_type='report_admin',
            payload={'status': status, 'mode': 'active', 'rule': 'communication'}))
    payload = {'revision': report['revision'], 'operation': 'promote'}
    if status == 'sending':
        with pytest.raises(admin_incidents.IncidentConflict):
            store.update_case(report['id'], 3, 'Admin', payload)
    else:
        store.update_case(report['id'], 3, 'Admin', payload)
    with database() as session:
        case = session.get(AdminIncident, report['id'])
        assert (case.case_details is not None) == (status == 'queued')
        event = next(event for event in case.events if event.event_type == 'report_admin')
        assert event.payload['status'] == ('manual' if status == 'queued' else 'sending')


def test_case_adoption_waits_for_reserved_game_action_to_finish(database):
    report, _ = admin_incidents.create_incident(server_number=3, source='manual', reason='Public fixture', actor='Admin')
    with database() as session:
        case = session.get(AdminIncident, report['id'])
        case.events.append(AdminIncidentEvent(actor='Admin', event_type='action_started',
            idempotency_key='pending-fixture', payload={'action': 'message'}))
    payload = {'revision': report['revision'], 'operation': 'promote'}
    with pytest.raises(ValueError, match='in-flight'):
        store.update_case(report['id'], 3, 'Admin', payload)
    admin_incidents.complete_incident_action('pending-fixture', result={'sent': True})
    with database() as session:
        revision = session.get(AdminIncident, report['id']).revision
    result = store.update_case(report['id'], 3, 'Admin', {**payload, 'revision': revision})
    assert result['case_details'] is not None
