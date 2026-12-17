from typing import NotRequired, TypedDict

from pydantic import Field

from rcon.user_config.utils import BaseUserConfig, key_check, set_user_config


class RconConnectionSettingsType(TypedDict):
    no_game_server: NotRequired[bool]
    thread_pool_size: int
    performance_statistics_enabled: bool
    performance_statistics_interval_seconds: int


class RconConnectionSettingsUserConfig(BaseUserConfig):
    no_game_server: bool = Field(default=False, strict=True)
    # TODO: max open and threadpool seem redundant
    # TODO: been made entirely redundant since RCON V2, remove
    thread_pool_size: int = Field(ge=1, le=100, default=20)
    performance_statistics_enabled: bool = Field(default=False)
    performance_statistics_interval_seconds: int = Field(default=30)

    @staticmethod
    def save_to_db(values: RconConnectionSettingsType, dry_run=False):
        key_check(
            RconConnectionSettingsType.__required_keys__,
            RconConnectionSettingsType.__optional_keys__,
            values.keys(),
        )

        # Older clients omit the switch. Saving telemetry must not reconnect
        # an installation deliberately disconnected by its administrator.
        if "no_game_server" not in values:
            previous = RconConnectionSettingsUserConfig.load_from_db(
                default_on_validation_error=False
            )
            values = {**values, "no_game_server": previous.no_game_server}
        validated_conf = RconConnectionSettingsUserConfig(
            no_game_server=values["no_game_server"],
            thread_pool_size=values.get("thread_pool_size"),
            performance_statistics_enabled=values.get("performance_statistics_enabled"),
            performance_statistics_interval_seconds=values.get("performance_statistics_interval_seconds"),
        )

        if not dry_run:
            from rcon.game_standby import invalidate_access

            set_user_config(RconConnectionSettingsUserConfig.KEY(), validated_conf)
            invalidate_access()
