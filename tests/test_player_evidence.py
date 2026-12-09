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
    admin_incidents.mutate_incident(case['id'], actor='Admin', expected_revision=edited['revision'],operation='resolved',payload={'text':'Evidence reviewed'})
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
