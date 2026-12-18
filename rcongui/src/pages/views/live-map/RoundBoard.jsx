import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  FlagOutlined,
  LayersOutlined,
  TimerOutlined,
} from "@mui/icons-material";
import { alpha } from "@mui/material/styles";
import {
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Chip,
  Divider,
  FormControlLabel,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
} from "@mui/material";
import { cmd } from "@/utils/fetchUtils";
import { isFakeMode } from "@/mirage/demo-data";
import { getThemeTeamColor } from "@/themes/teamColors";
import { artillery } from "../../settings/maps/geofences/artillery.mjs";
import { battlefield } from "./battlefield.mjs";
import { boardCopy } from "./board-copy";

const teams = ["allies", "axis"];
export function useBattlefield(frame, canManage, language, team) {
  const [perspective, setPerspective] = useState("allies");
  const [layers, setLayers] = useState({
    hq: true,
    cap: true,
    capNames: false,
    boundaries: true,
    grid: true,
    candidates: false,
    guns: false,
    zones: true,
    heat: "none",
  });
  const mapId = frame?.battlefield?.area.id;
  const opts = {
    enabled: !!(canManage && mapId),
    refetchIntervalInBackground: false,
    retry: false,
    gcTime: 0,
  };
  const config = useQuery({
    ...opts,
    queryKey: ["geofence-config", window.location.origin, mapId],
    queryFn: ({ signal }) => cmd.GET_GEOFENCES(signal),
    refetchInterval: 15000,
  });
  const activity = useQuery({
    ...opts,
    queryKey: ["geofence-round", mapId],
    queryFn: async ({ signal }) => ({
      ...(await cmd.GET_GEOFENCE_ACTIVITY(mapId, signal)),
      received: performance.now() / 1000,
    }),
    refetchInterval: 5000,
  });
  const recent =
    activity.data &&
    !activity.isError &&
    performance.now() / 1000 - activity.data.received < 14;
  const board = battlefield(
    frame,
    opts.enabled && !config.isError ? config.data : null,
    opts.enabled && recent ? activity.data : null,
    team === "all" ? perspective : team,
    { showBothHQs: team === "all" }
  );
  return (
    board && {
      ...board,
      sectors: board.caps.length
        ? board.caps
        : layers.zones && board.plan
        ? board.plan.bands
        : [],
      canManage,
      unavailable: config.isError || activity.isError,
      t: boardCopy[language] || boardCopy.en,
      layers,
      setPerspective,
      change: (key, v) => setLayers((old) => ({ ...old, [key]: v })),
      guns: board.mode === "warfare" && artillery(board.map, board.night),
    }
  );
}

export function Score({ board: b }) {
  const theme = useTheme();
  const clock =
    b.remaining == null
      ? "–"
      : Math.floor(b.remaining / 60) +
        ":" +
        String(b.remaining % 60).padStart(2, "0");
  const team = (side) => (
    <Box
      component="span"
      sx={{
        color: getThemeTeamColor(theme, side),
        fontWeight: 800,
        display: "inline-flex",
        gap: 0.75,
        alignItems: "center",
      }}
    >
      <Box
        component="span"
        aria-hidden="true"
        sx={{
          width: 8,
          height: 8,
          bgcolor: "currentColor",
          borderRadius: side === "allies" ? "50%" : 0,
          transform: side === "axis" ? "rotate(45deg)" : undefined,
        }}
      />
      {b.map[side].toUpperCase()}
      <Box
        component="span"
        sx={{ fontSize: 12, color: "text.secondary", fontWeight: 500 }}
      >
        ({b.summary[side].count})
      </Box>
    </Box>
  );
  return (
    <Stack
      direction="row"
      data-testid="round-score"
      useFlexGap
      alignItems="center"
      gap={1.25}
      flexWrap="wrap"
      sx={{ fontVariantNumeric: "tabular-nums" }}
    >
      {team("allies")}
      <Typography
        aria-label={b.t.score}
        sx={{ fontWeight: 800, fontSize: 19, letterSpacing: 1 }}
      >
        {b.scores.join(" : ")}
      </Typography>
      {team("axis")}
      <Typography
        variant="body2"
        sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
        aria-label={b.t.clock}
        title={b.t.clock}
      >
        <TimerOutlined sx={{ fontSize: 16, color: "text.secondary" }} />{" "}
        <b>{clock}</b>
      </Typography>
    </Stack>
  );
}

export function RoundPanel({ board: b, team, onTeam, onFocus, playerLayers }) {
  const theme = useTheme(),
    { t, layers } = b;
  const current = b.summary[b.side];
  const customZones = current.blocked.filter((zone) => !zone.hq);
  const toggle = (key) => (
    <FormControlLabel
      key={key}
      sx={{ m: 0, "& .MuiTypography-root": { fontSize: 13 } }}
      control={
        <Checkbox
          size="small"
          sx={{ p: 0.5 }}
          checked={layers[key]}
          onChange={(_, v) => b.change(key, v)}
        />
      }
      label={t[key]}
    />
  );
  const status = b.unavailable ? "noFeed" : b.state;
  const color = (side) =>
    side ? getThemeTeamColor(theme, side) : theme.palette.text.secondary;
  return (
    <Stack
      gap={1}
      data-testid="round-panel"
      data-theme-surface="panel"
      sx={{
        bgcolor: "background.paper",
        border: 1,
        borderColor: "divider",
        p: 1.75,
        minWidth: 0,
      }}
    >
      {b.caps.length > 0 && (
        <>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography
              variant="subtitle2"
              fontWeight={800}
              sx={{ display: "flex", gap: 0.75, alignItems: "center" }}
            >
              <FlagOutlined sx={{ fontSize: 18, color: "primary.main" }} />
              {t.cap}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {b.known}/5{" "}
              {b.caps.some((c) => c.source === "configured")
                ? t.configured
                : t.known}
            </Typography>
          </Stack>
          <Stack gap={0.5}>
            {b.caps.map(({ range, owner, point, source, rect }) => (
              <ButtonBase
                key={range}
                title={t.focus + " · " + t[source]}
                onClick={() => onFocus({ point, rect })}
                data-testid="round-sector"
                sx={{
                  display: "grid",
                  textAlign: "left",
                  "&:hover, &:focus-visible": {
                    bgcolor: "action.selected",
                    outline: "1px solid",
                    outlineColor: "primary.main",
                  },
                  alignItems: "center",
                  gridTemplateColumns: "38px minmax(0,1fr) auto",
                  gap: 0.75,
                  borderLeft: 3,
                  borderColor: color(owner),
                  bgcolor: alpha(color(owner), owner ? 0.105 : 0.06),
                  borderRadius: "0 5px 5px 0",
                  py: 0.875,
                  px: 1.25,
                }}
              >
                <Typography variant="caption" fontWeight={800}>
                  {range}
                </Typography>
                <Typography
                  variant="body2"
                  color={point ? "text.primary" : "text.secondary"}
                  fontWeight={point ? 600 : 400}
                  sx={{ overflowWrap: "anywhere" }}
                >
                  {point?.name || t.unknown}
                </Typography>
                <Typography
                  variant="caption"
                  fontWeight={700}
                  sx={{ color: color(owner) }}
                >
                  {owner ? b.map[owner].toUpperCase() : t.neutral}
                </Typography>
              </ButtonBase>
            ))}
          </Stack>
          {b.known < 5 && layers.candidates && (
            <Typography variant="caption" color="text.secondary">
              {t.possible}
            </Typography>
          )}
          <Divider />
        </>
      )}
      <Typography
        variant="subtitle2"
        fontWeight={800}
        sx={{ display: "flex", gap: 0.75, alignItems: "center" }}
      >
        <LayersOutlined sx={{ fontSize: 18, color: "primary.main" }} />
        {t.layers}
      </Typography>
      <Box>
        {playerLayers}
        <Stack direction="row" flexWrap="wrap" useFlexGap columnGap={1}>
          {b.caps.length > 0 && toggle("cap")}
          {b.known > 0 && layers.cap && toggle("capNames")}
          {b.sectors.length > 0 && toggle("boundaries")}
          {!b.small && toggle("grid")}
          {b.hqs.length > 0 && toggle("hq")}
          {!!b.guns && toggle("guns")}
          {b.caps.length > 0 && b.known < 5 && toggle("candidates")}
          {["on", "dry"].includes(b.state) && toggle("zones")}
        </Stack>
      </Box>
      {b.canManage && (
        <>
          <Divider />
          <Stack
            direction="row"
            gap={1}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
            justifyContent="space-between"
          >
            <Chip
              size="small"
              label={t[status] || t.waiting}
              variant="outlined"
              color={
                status === "on"
                  ? "success"
                  : status === "dry"
                  ? "info"
                  : "default"
              }
            />
            <Button
              size="small"
              component={Link}
              to={
                "/settings/maps/geofences" +
                (isFakeMode() ? window.location.search : "")
              }
            >
              {t.edit}
            </Button>
          </Stack>
          {["on", "dry"].includes(b.state) && (
            <>
              <Typography variant="caption" color="text.secondary">
                {t.access}
              </Typography>
              <ToggleButtonGroup
                size="small"
                exclusive
                fullWidth
                value={b.side}
                onChange={(_, side) => {
                  if (side) {
                    b.setPerspective(side);
                    if (team !== "all") onTeam(side);
                  }
                }}
              >
                {teams.map((side) => (
                  <ToggleButton
                    key={side}
                    value={side}
                    sx={{
                      gap: 1,
                      fontWeight: 700,
                      "&.Mui-selected": {
                        color: color(side),
                        borderColor: color(side),
                      },
                    }}
                  >
                    {b.map[side].toUpperCase()} {b.summary[side].range}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
              {(current.range || b.shapes.length > 0 || b.hqProtection.length > 0) && layers.zones && (
                <Typography variant="caption" color="text.secondary">
                  {b.plan && t.accessLegend + " "}
                  {t.legend}
                  {b.hqProtection.length > 0 && " " + t.hqLegend}
                </Typography>
              )}
              {b.hqProtection.some(({ status }) => status === "hqPaused") && (
                <Typography variant="body2" color="warning.main">
                  {t.unclear}
                </Typography>
              )}
              {!current.range && !b.shapes.length && !b.hqProtection.length && (
                <Typography variant="body2">{t.noRules}</Typography>
              )}
              <Stack direction="row" gap={0.5} flexWrap="wrap" useFlexGap>
                {customZones.map((z) => (
                  <Chip key={z.name} size="small" variant="outlined" label={z.name} />
                ))}
                {b.hqProtection.map(({ zone, owner, status }) => (
                  <Chip
                    key={zone.name}
                    size="small"
                    variant="outlined"
                    data-testid="hq-protection-status"
                    data-hq-owner={owner}
                      sx={{ color: color(owner), borderColor: color(owner), height: "auto",
                        "& .MuiChip-label": { whiteSpace: "normal", overflowWrap: "anywhere", py: 0.4 },
                      borderStyle: status === "hqProtected" ? "solid" : "dashed" }}
                    label={
                      <>
                        <span style={{color: color(owner)}} aria-hidden="true">
                          {owner === "axis" ? "◆ " : "● "}
                        </span>
                        {zone.name + " · " + t[status] +
                          (status === "hqProtected" && zone.buffer_m ? " +" + zone.buffer_m + " m" : "")}
                          {status === "hqProtected" && !!zone.node_roles?.length && (
                            <Box component="span" display="block">
                              {t.nodeOnly} · {zone.node_roles.map((role) => t[role]).join(", ")}
                            </Box>
                          )}
                      </>
                    }
                  />
                ))}
              </Stack>
            </>
          )}
          {b.data && (
            <>
              <Divider />
              <Stack direction="row" useFlexGap gap={0.5} flexWrap="wrap">
                {["heat", "kills"].map((key) => (
                  <Button
                    key={key}
                    size="small"
                    variant={layers.heat === key ? "contained" : "outlined"}
                    aria-pressed={layers.heat === key}
                    onClick={() =>
                      b.change("heat", layers.heat === key ? "none" : key)
                    }
                  >
                    {key === "heat" ? t.entry : t.kills}
                  </Button>
                ))}
              </Stack>
              {layers.heat !== "none" && (
                <Typography variant="caption">{t.history}</Typography>
              )}
            </>
          )}
        </>
      )}
    </Stack>
  );
}
