import PlayerInitials from "@/components/shared/PlayerInitials";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { memo, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Avatar,
  Box,
  Checkbox,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { generatePlayerActions } from "@/features/player-action/actions";
import PlayerIdentifiers from "@/components/player/profile/Identifiers";
import ProfileActions from "@/components/player/profile/Actions";
import PlatformChip from "@/components/player/profile/Platform";
import CountryChip from "@/components/player/profile/Country";
import LevelChip from "@/components/player/profile/Level";
import { OnlineStatusBadge } from "@/components/player/profile/styled";
import LinkedAccounts from "@/components/player/profile/LinkedAccounts";
import { getPlatformLabel } from "@/constants/platforms";

const PlayerRecordsListRow = memo(function PlayerRecordsListRow({
  player,
  selected,
  onSelect,
}) {
  const { t, i18n } = useTranslation();
  const actionList = useMemo(
    () =>
      generatePlayerActions({
        multiAction: false,
        onlineAction: player.is_online,
      }),
    [player.is_online]
  );
  const name =
    player?.account?.name ??
    player.names?.[0]?.name ??
    player?.soldier?.name ??
    "???";
  const avatar = player?.steaminfo?.profile?.avatar ?? name;
  const penalties = player?.penalty_count ?? {};
  const lastSeenRelative = dayjs(player.last_seen_timestamp_ms)
    .locale(i18n.language)
    .fromNow();
  const lastSeen = player.last_seen_observation_window_ms
    ? t("records.players.observedApproximately", { time: lastSeenRelative })
    : lastSeenRelative;
  const totalPlaytime = dayjs
    .duration((player.total_playtime_seconds ?? 0) * 1000)
    .asHours()
    .toFixed(1);
  const level = player?.level ?? player?.soldier?.level;
  const platform = player?.platform ?? player?.soldier?.platform;
  const country =
    player?.country ?? player?.account?.country ?? player?.steaminfo?.country;

  return (
    <TableRow
      hover
      selected={selected}
      sx={{
        "& .MuiTableCell-root": { py: 1, verticalAlign: "middle" },
        "&.Mui-selected": {
          bgcolor: (theme) => `${theme.palette.primary.main}14`,
        },
      }}
    >
      <TableCell padding="checkbox">
        <Checkbox
          size="small"
          checked={selected}
          onChange={() => onSelect(player)}
          inputProps={{
            "aria-label": t("records.players.selectPlayer", { name }),
          }}
        />
      </TableCell>
      <TableCell>
        <Stack direction="row" spacing={1} alignItems="center" minWidth={240}>
          <OnlineStatusBadge
            overlap="circular"
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            variant="dot"
            isOnline={player.is_online}
          >
            <Avatar src={avatar} sx={{ width: 38, height: 38 }}>
              {name[0]}
            </Avatar>
          </OnlineStatusBadge>
          <Box minWidth={0} sx={{ flex: 1 }}>
            <Typography fontWeight={600} noWrap>
              <Link
                style={{ color: "inherit" }}
                to={`/records/players/${player.player_id}`}
              >
                {name}
              </Link>
            </Typography>
            <PlayerIdentifiers player={player} variant="compact" />
          </Box>
        </Stack>
      </TableCell>
      <TableCell>
        <Stack
          direction="row"
          spacing={0.5}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
        >
          <LevelChip
            level={level}
            playerId={player.player_id}
            currentSoldierData={player?.soldier}
          />
          <PlatformChip
            platform={platform}
            player={player}
            playerId={player.player_id}
            currentSoldierData={player?.soldier}
          />
          <CountryChip
            country={country}
            playerId={player.player_id}
            currentAccountData={player?.account}
          />
        </Stack>
      </TableCell>
      <TableCell>
        {player?.identity?.linked_accounts?.length ? (
          <LinkedAccounts
            player={player}
            compact
            showLabel={false}
            showWarnings={false}
          />
        ) : (
          <Typography color="text.secondary">—</Typography>
        )}
      </TableCell>
      <TableCell>
        <Typography variant="body2" noWrap>
          {lastSeen}
        </Typography>
      </TableCell>
      <TableCell>
        <Typography variant="body2" noWrap>
          {totalPlaytime} {t("records.players.hours")}
        </Typography>
      </TableCell>
      <TableCell>
        <Stack direction="row" spacing={1} alignItems="center">
          {[
            ["PUNISH", "P"],
            ["KICK", "K"],
            ["TEMPBAN", "T"],
            ["PERMABAN", "D"],
          ].map(([type, abbreviation]) => (
            <Tooltip key={type} title={t(`actions.types.${type}`)}>
              <Typography
                component="span"
                variant="caption"
                color={
                  (penalties[type] ?? 0) > 0 ? "text.primary" : "text.secondary"
                }
                whiteSpace="nowrap"
              >
                {abbreviation} {penalties[type] ?? 0}
              </Typography>
            </Tooltip>
          ))}
        </Stack>
      </TableCell>
      <TableCell align="right">
        <ProfileActions
          player={player}
          actions={actionList}
          aria-label={t("records.players.openPlayerActions", { name })}
          sx={{ width: 36, height: 36 }}
        />
      </TableCell>
    </TableRow>
  );
});

const MobilePlayerRecordsListRow = memo(function MobilePlayerRecordsListRow({
  picking,
  player,
  selected,
  onSelect,
}) {
  const { t, i18n } = useTranslation();
  const actionList = useMemo(
    () =>
      generatePlayerActions({
        multiAction: false,
        onlineAction: player.is_online,
      }),
    [player.is_online]
  );
  const name =
    player?.account?.name ??
    player.names?.[0]?.name ??
    player?.soldier?.name ??
    "???";
  const avatar = player?.steaminfo?.profile?.avatar;
  const level = player?.level ?? player?.soldier?.level;
  const platform = player?.platform ?? player?.soldier?.platform;
  const lastSeenRelative = dayjs(player.last_seen_timestamp_ms)
    .locale(i18n.language)
    .fromNow();
  const lastSeen = player.last_seen_observation_window_ms
    ? t("records.players.observedApproximately", { time: lastSeenRelative })
    : lastSeenRelative;
  const aurora = useAuroraPhone();
  const hasLinkedAccounts = Boolean(player?.identity?.linked_accounts?.length);

  return (
    <Box
      component="li"
      sx={{
        alignItems: "center",
        bgcolor: selected ? "action.selected" : "transparent",
        borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
        display: "grid",
        gridTemplateColumns: picking
          ? "44px 36px minmax(0, 1fr) 44px"
          : "36px minmax(0, 1fr) 44px",
        minHeight: 72,
        py: 1,
        pr: 0.5,
        pl: picking || aurora ? 0.5 : 1.5,
        ...(aurora && {
          gridTemplateColumns: picking
            ? "44px 44px minmax(0,1fr) 44px"
            : "46px minmax(0,1fr) 44px",
          minHeight: 68,
        }),
        "&:last-child": { borderBottom: 0 },
      }}
    >
      {picking && (
        <Checkbox
          size="small"
          checked={selected}
          onChange={() => onSelect(player)}
          inputProps={{
            "aria-label": t("records.players.selectPlayer", { name }),
          }}
          sx={{ minHeight: 44, minWidth: 44 }}
        />
      )}
      <OnlineStatusBadge
        overlap="circular"
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        variant="dot"
        isOnline={player.is_online}
      >
        {aurora && !avatar ? (
          <PlayerInitials player={{ name, player_id: player.player_id }} />
        ) : (
          <Avatar
            src={avatar}
            sx={{
              width: aurora ? 42 : 34,
              height: aurora ? 42 : 34,
              fontSize: 14,
            }}
          >
            {name[0]}
          </Avatar>
        )}
      </OnlineStatusBadge>
      <Box
        component={Link}
        to={`/records/players/${player.player_id}`}
        sx={(theme) => ({
          color: "inherit",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          minHeight: 44,
          minWidth: 0,
          pl: 1,
          textDecoration: "none",
          "&:focus-visible": {
            outline: `2px solid ${theme.palette.primary.main}`,
            outlineOffset: 2,
          },
        })}
      >
        <Stack direction="row" spacing={0.75} alignItems="baseline">
          <Typography
            fontWeight={700}
            noWrap
            sx={{
              color: "text.primary",
              minWidth: 0,
              ...(aurora && { fontSize: 16, lineHeight: 1.35 }),
            }}
          >
            {name}
          </Typography>
        </Stack>
        <Stack
          direction="row"
          gap={0.75}
          alignItems="center"
          sx={{ minWidth: 0, mt: 0.25 }}
        >
          <Typography variant="caption" color="text.secondary" noWrap>
            {t("views.table.level")} {level ?? "–"}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            · {getPlatformLabel(platform) || t("common.unknown")}
          </Typography>
        </Stack>
        <Typography
          variant="caption"
          color={player.is_online ? "success.main" : "text.secondary"}
          noWrap
          sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
        >
          {lastSeen}
        </Typography>
        {hasLinkedAccounts ? (
          <LinkedAccounts
            player={player}
            compact
            interactive={false}
            showLabel={false}
            showWarnings={false}
          />
        ) : null}
      </Box>
      <ProfileActions
        player={player}
        actions={actionList}
        aria-label={t("records.players.openPlayerActions", { name })}
        sx={{ width: 44, height: 44 }}
      />
    </Box>
  );
});

export default function PlayerRecordsList({
  picking = true,
  players,
  selectedIds,
  onSelect,
}) {
  const { t } = useTranslation();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));

  if (compact) {
    return (
      <Box
        data-theme-surface="table-body"
        component="ul"
        aria-label={t("records.players.listLabel")}
        sx={{
          border: (theme) => `1px solid ${theme.palette.divider}`,
          bgcolor: "background.paper",
          listStyle: "none",
          m: 0,
          p: 0,
        }}
      >
        {players.map((player) => (
          <MobilePlayerRecordsListRow
            picking={picking}
            key={player.player_id}
            player={player}
            selected={selectedIds.has(player.player_id)}
            onSelect={onSelect}
          />
        ))}
      </Box>
    );
  }

  return (
    <TableContainer
      data-theme-surface="table-body"
      sx={{
        border: (theme) => `1px solid ${theme.palette.divider}`,
        borderRadius: 0,
        bgcolor: "background.paper",
      }}
    >
      <Table size="small" aria-label={t("records.players.listLabel")}>
        <TableHead>
          <TableRow>
            <TableCell padding="checkbox" />
            <TableCell>{t("records.players.player")}</TableCell>
            <TableCell>{t("records.players.platformLevel")}</TableCell>
            <TableCell>{t("records.players.accountLink")}</TableCell>
            <TableCell>{t("records.players.lastSeen")}</TableCell>
            <TableCell>{t("records.players.totalPlaytime")}</TableCell>
            <TableCell>{t("records.players.sanctions")}</TableCell>
            <TableCell align="right">{t("common.actions")}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {players.map((player) => (
            <PlayerRecordsListRow
              key={player.player_id}
              player={player}
              selected={selectedIds.has(player.player_id)}
              onSelect={onSelect}
            />
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
