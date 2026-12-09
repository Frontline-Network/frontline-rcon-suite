"""One language setting, preserved legacy values and atomic account edits."""
import os
os.environ.setdefault('SERVER_NUMBER', '1')
os.environ.setdefault('HLL_MAINTENANCE_CONTAINER', '1')
from contextlib import contextmanager
from unittest.mock import Mock
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from rcon import models, player_language as languages, voice_language as voice, api_commands
from rcon.models import PlayerID, PlayerAccount
from rcon.api_commands import RconAPI
from rcon.user_config.player_language import PlayerLanguageUserConfig
ID = '76561198000000999'

@pytest.fixture
def database(monkeypatch):
    engine = create_engine('sqlite://')
    for cls in (PlayerID, PlayerAccount,
                voice.VoiceLanguagePreference, voice.VoiceVerifiedIdentity):
        cls.__table__.create(engine)
    @contextmanager
    def session():
        with Session(engine) as sess:
            try:
                yield sess
                sess.commit()
            except Exception:
                sess.rollback()
                raise
    for module in (models, languages, api_commands):
        monkeypatch.setattr(module, 'enter_session', session)
    monkeypatch.setattr(PlayerLanguageUserConfig, 'load_from_db', classmethod(lambda cls, **kw: cls(enabled=False)))
    with session() as sess:
        player = PlayerID(player_id=ID)
        player.account = PlayerAccount(name='Original', lang='fr')
        sess.add(player)
    return session

def account(database):
    with database() as sess:
        return sess.scalar(select(PlayerAccount)).to_dict()

def test_legacy_account_language_is_preserved_without_migrating_on_read(database):
    assert languages.get_profile(ID)['language'] == 'fr'
    assert languages.get_profile(ID)['source'] == 'account'
    with database() as sess:
        assert sess.query(voice.VoiceLanguagePreference).count() == 0

def test_explicit_and_bilingual_preferences_win_without_overflowing_legacy_field(database):
    result = languages.set_language(ID, 'de+en')
    assert result['language'] == 'de+en' and result['explicit']
    assert account(database)['lang'] == 'fr'  # String(2), never truncate bilingual mode.
    RconAPI.__new__(RconAPI).edit_player_account(ID, name='Changed')
    assert languages.preferred_language(ID) == 'de+en'
    assert account(database)['name'] == 'Changed'

def test_setting_iso_language_updates_both_canonical_and_legacy_view(database):
    languages.set_language(ID, 'pl')
    assert languages.preferred_language(ID) == account(database)['lang'] == 'pl'

def test_account_edit_uses_the_same_preference_store(database):
    RconAPI.__new__(RconAPI).edit_player_account(ID, name='Changed', lang='de+en')
    assert languages.get_profile(ID)['language'] == 'de+en'
    assert account(database)['name'] == 'Changed'
    assert account(database)['lang'] == 'fr'

def test_unchanged_legacy_field_does_not_reset_newer_explicit_preference(database):
    languages.set_language(ID, 'de+en')
    RconAPI.__new__(RconAPI).edit_player_account(ID, name='Changed', lang='fr')
    assert languages.get_profile(ID)['language'] == 'de+en'

def test_language_failure_rolls_back_account_metadata(database, monkeypatch):
    monkeypatch.setattr(voice, 'set_language', Mock(side_effect=RuntimeError('store unavailable')))
    with pytest.raises(RuntimeError):
        RconAPI.__new__(RconAPI).edit_player_account(ID, name='Must not persist', lang='de')
    assert account(database)['name'] == 'Original'

def test_invalid_language_cannot_partially_save_account(database):
    with pytest.raises(ValueError):
        RconAPI.__new__(RconAPI).edit_player_account(ID, name='Must not persist', lang='invented')
    assert account(database)['name'] == 'Original'

def test_nonexplicit_detection_does_not_replace_a_legacy_account_choice(database):
    with database() as sess:
        sess.add(voice.VoiceLanguagePreference(identity='game:'+ID, language='de', explicit=False, updated=1))
    assert languages.get_profile(ID)['language'] == 'fr'


def test_shared_editor_can_explicitly_choose_the_old_mirror_value(database):
    languages.set_language(ID, 'de+en')
    RconAPI.__new__(RconAPI).edit_player_account(ID, name='Changed', language='fr')
    assert languages.get_profile(ID)['language'] == 'fr'


def test_conflicting_language_payload_cannot_save_metadata(database):
    with pytest.raises(ValueError, match='Conflicting'):
        RconAPI.__new__(RconAPI).edit_player_account(ID, name='Must not persist', lang='de', language='fr')
    assert account(database)['name'] == 'Original'
