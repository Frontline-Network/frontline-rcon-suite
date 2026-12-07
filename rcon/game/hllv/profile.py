from rcon.game.base import GameProfile, SectorLayoutCapabilities
from rcon.game.hllv.maps import HLLV_LAYERS, HLLV_MAPS, parse_layer
from rcon.game.hllv.player_adapter import HLLVPlayerInfoAdapter
from rcon.game.hllv.roles import HLLV_ROLE_LABELS, HLLV_ROLES
from rcon.game.hllv.weapons import HLLV_WEAPON_SIDES, HLLV_WEAPONS
from rcon.maps import GameMode, Team
from rcon.types import GameEnum

HLLV_PROFILE = GameProfile(
    game=GameEnum.HLL_VIETNAM,
    maps=HLLV_MAPS,
    layers=HLLV_LAYERS,
    layer_parser=parse_layer,
    roles=HLLV_ROLES,
    role_labels=HLLV_ROLE_LABELS,
    weapons=HLLV_WEAPONS,
    weapon_sides=HLLV_WEAPON_SIDES,
    supported_game_modes=frozenset(
        {
            GameMode.WARFARE,
            GameMode.OFFENSIVE,
            GameMode.CONQUEST,
            GameMode.DOMINATION,
        }
    ),
    match_timer_modes=frozenset({GameMode.WARFARE, GameMode.OFFENSIVE}),
    warmup_timer_modes=frozenset({GameMode.WARFARE}),
    # HLLV exposes the selectable indices through GetClientReferenceData and
    # accepts SetSectorLayout with the current MapId.  Its V2 protocol has no
    # independent remove/reset command.
    sector_layout=SectorLayoutCapabilities(read=True, set=True),
    game_mode_aliases={
        "nva offensive": GameMode.OFFENSIVE,
        "us offensive": GameMode.OFFENSIVE,
        "nva & allies offensive": GameMode.OFFENSIVE,
        "us & allies offensive": GameMode.OFFENSIVE,
    },
    player_adapter=HLLVPlayerInfoAdapter(),
    team_ids={Team.ALLIES: 1, Team.AXIS: 2},
)
