"""Update 22 layer IDs, client artwork and map metadata."""
import json
from contextlib import nullcontext
from pathlib import Path
from unittest.mock import patch

import pytest

from rcon.game.hll.profile import HLL_PROFILE
from rcon.game.hllv.profile import HLLV_PROFILE
from rcon.maps import Environment, GameMode, Orientation, Team, get_all_layers_by_map, sort_maps_by_gamemode
from rcon.message_variables import format_map_vote


LAKE = [
    (f'lakebalaton_{mode}_{environment}', game_mode, attackers, environment)
    for mode, game_mode, attackers in (
        ('warfare', GameMode.WARFARE, None),
        ('offensiverus', GameMode.OFFENSIVE, Team.ALLIES),
        ('offensiveger', GameMode.OFFENSIVE, Team.AXIS),
        ('skirmish', GameMode.SKIRMISH, None),
    )
    for environment in ('day', 'dusk', 'dawn')
]
CONQUEST = [
    ('HIL_L_1944_Conquest_Day', 'hill400'),
    ('UTA_L_1944_Conquest_Day', 'utahbeach'),
    ('smolensk_conquest_day', 'smolensk'),
    ('tobruk_conquest_day', 'tobruk'),
    ('KHA_L_1943_Conquest_Day', 'kharkov'),
    ('lakebalaton_conquest_day', 'lakebalaton'),
]
IDS = [entry[0] for entry in LAKE + CONQUEST]


@pytest.mark.parametrize('layer_id,mode,attackers,environment', LAKE)
def test_lake_balaton_metadata_and_offensive_sides(layer_id, mode, attackers, environment, caplog):
    layer = HLL_PROFILE.parse_layer(layer_id)
    assert layer.id == layer_id
    assert layer.map.id == 'lakebalaton'
    assert layer.map.pretty_name == 'Lake Balaton'
    assert layer.game_mode == mode
    assert layer.attackers == attackers
    assert layer.environment == Environment(environment)
    assert layer.map.allies.name == 'rus' and layer.map.axis.name == 'ger'
    if attackers:
        assert layer.attacking_faction.name == ('rus' if attackers == Team.ALLIES else 'ger')
    assert not any('Unknown layer' in r.message for r in caplog.records)


@pytest.mark.parametrize('layer_id,map_id', CONQUEST)
def test_conquest_preserves_exact_command_ids_and_canonical_map_metadata(layer_id, map_id, caplog):
    layer = HLL_PROFILE.parse_layer(layer_id.swapcase())
    assert layer.id == layer_id
    assert layer.map is HLL_PROFILE.maps[map_id]
    assert layer.game_mode == HLL_PROFILE.parse_game_mode('Conquest')
    assert layer.environment == Environment.DAY and layer.attackers is None
    assert layer in sort_maps_by_gamemode([layer])
    assert layer in get_all_layers_by_map(layer.map)
    assert not any('Unknown layer' in r.message for r in caplog.records)


@pytest.mark.parametrize('layer_id', IDS)
def test_new_layers_serialize_and_remain_in_vote_messages(layer_id):
    layer = HLL_PROFILE.parse_layer(layer_id)
    serialized = layer.model_dump(mode='json')
    assert serialized['id'] == layer_id
    assert serialized['game_mode'] == layer.game_mode.value
    with patch('rcon.message_variables.VoteMap') as vote:
        vote.return_value.get_selection.return_value = [layer]
        assert layer.pretty_name in format_map_vote('by_mod_vertical_all')


def test_announcement_fixtures_match_backend_and_do_not_leak_into_vietnam():
    path = Path(__file__).parents[1] / 'rcongui/src/mirage/fixtures/hll-update22-layers.json'
    fixture = json.loads(path.read_text(encoding='utf-8'))
    assert [layer['id'] for layer in fixture] == IDS
    for item in fixture:
        assert item == HLL_PROFILE.parse_layer(item['id']).model_dump(mode='json')
    assert 'lakebalaton' not in HLLV_PROFILE.maps
    assert not set(id.lower() for id in IDS).intersection(HLLV_PROFILE.layers)


def test_update22_has_distinct_previews_and_icons():
    root = Path(__file__).parents[1] / 'assets/images/maps'
    names = {HLL_PROFILE.parse_layer(id).image_name for id in IDS}
    assert len(names) == len(IDS)
    assert 'unknown.webp' not in names
    for subdir in (root, root / 'icons'):
        assert len({(subdir / name).read_bytes() for name in names}) == len(IDS)
    lake = HLL_PROFILE.maps['lakebalaton']
    assert lake.orientation == Orientation.VERTICAL
    assert lake.tag == 'BLT'
    assert [m.id for m in HLL_PROFILE.maps.values() if m.tag == lake.tag] == ['lakebalaton']


def test_new_layers_are_inserted_with_exact_server_ids_only_when_offered():
    from rcon.commands import ServerCtl
    from rcon.rcon import Rcon
    instance = Rcon.__new__(Rcon)
    with patch.object(Rcon, 'get_map_rotation', return_value={'maps': []}), \
         patch.object(ServerCtl, 'get_maps', return_value=IDS), \
         patch('rcon.rcon.invalidates', return_value=nullcontext()), \
         patch.object(ServerCtl, 'add_map_to_rotation_at_index') as add:
        result = instance.add_maps_to_rotation(IDS)
    assert [entry['map_name'] for entry in result] == IDS
    assert [call.args for call in add.call_args_list] == [(id, index) for index, id in enumerate(IDS)]


def test_announced_layers_are_not_inserted_on_a_pre_update_server():
    from rcon.commands import HLLCommandFailedError, ServerCtl
    from rcon.rcon import Rcon
    instance = Rcon.__new__(Rcon)
    with patch.object(Rcon, 'get_map_rotation', return_value={'maps': []}), \
         patch.object(ServerCtl, 'get_maps', return_value=['foy_warfare']), \
         patch.object(ServerCtl, 'add_map_to_rotation_at_index') as add:
        with pytest.raises(HLLCommandFailedError, match='Maps not offered'):
            instance.add_maps_to_rotation(IDS)
    add.assert_not_called()
