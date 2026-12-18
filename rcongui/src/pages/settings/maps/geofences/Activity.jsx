import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { cmd } from "@/utils/fetchUtils";
import { useAuth } from "@/hooks/useAuth";
import { demoGeofenceRound, isFakeMode } from "@/mirage/demo-data";
import { canUse, liveMapRequest } from "@/pages/views/live-map/api";
import { opposite, simulationTarget } from "./zones.mjs";
import { displayedZone, liveZones } from "./headquarters.mjs";
import { livePreviewState, previewPlayers } from "./features.mjs";
import { sectorPlan, previewSectors } from "./sectors.mjs";

const now = () => performance.now() / 1000;

async function snapshot(map) {
  const start = now();
  if (isFakeMode()) {
    const round = demoGeofenceRound(map.id);
    const players = Array.from({ length: 44 }, (_, i) => {
      const x =
        map.playable.x1 +
        (map.playable.x2 - map.playable.x1) *
          (0.05 + ((i * 37) % 91) / 100 + Math.sin(start / 6 + i) * 0.012);
      const y =
        map.playable.y1 +
        (map.playable.y2 - map.playable.y1) * (0.05 + ((i * 23) % 91) / 100);
      return {
        name: "Demo " + (i + 1),
        player_id: i,
        team: i % 2 ? "axis" : "allies",
        role: i % 5 ? "rifleman" : "sniper",
        position_valid: true,
        position: {
          x: ((x - 5000) * map.width_m) / 100,
          y: ((y - 5000) * map.width_m) / 100,
          z: 1,
        },
      };
    });
    return {
      map: { id: round.layer, game_mode: round.game_mode, map: { id: map.id } },
      round_start: round.start,
      players,
      age_seconds: 0,
      received_at_monotonic: now(),
    };
  }
  const { enabled, snapshot: frame } = await liveMapRequest("snapshot");
  if (enabled === false) return { enabled: false };
  const end = now();
  return frame
    ? { ...frame, received_at_monotonic: end, transport_seconds: end - start }
    : null;
}

export function useActivity(
  map,
  zones,
  preview,
  team,
  score,
  objectives,
  preset,
  hasDraft
) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const { permissions } = useAuth();
  const allowed = isFakeMode() || canUse(permissions, "can_view_live_map");
  const [mode, setMode] = useState("sim");
  const [heat, setHeat] = useState(false);
  const [killHeat, setKillHeat] = useState(false);
  const [minute, setMinute] = useState(0);
  const [role, setRole] = useState("");
  const [targets, setTargets] = useState({});
  const [clock, setClock] = useState(now);
  const live = preview && mode === "live" && allowed && hasDraft;
  useEffect(() => {
    if (!hasDraft) setMode("sim");
  }, [hasDraft]);
  const dynamic = zones.some((z) => z.dynamic_hq);
  const active = preview && (live || heat || dynamic);
  const status = useQuery({
    queryKey: ["geofence-round", map.id],
    enabled: active,
    queryFn: async ({ signal }) => ({
      ...(await cmd.GET_GEOFENCE_ACTIVITY(map.id, signal)),
      received: now(),
    }),
    retry: false,
    gcTime: 0,
    refetchInterval: live ? 3000 : 10000,
  });
  const positions = useQuery({
    queryKey: ["geofence-live", map.id],
    enabled: live,
    queryFn: () => snapshot(map),
    retry: false,
    gcTime: 0,
    refetchInterval: 2500,
  });
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setClock(now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  const data =
    !status.isError && status.data && clock - status.data.received < 18
      ? status.data
      : null;
  const frame = positions.data;
  const owner = opposite[team],
    options = objectives[map.id]?.[owner] || {};
  const key = map.id + "-" + owner;
  const target = live
    ? data?.objectives?.[owner]
    : simulationTarget(options, targets[key]);
  const currentScore = (
    team === "allies" ? data?.scores : data?.scores?.slice().reverse()
  )?.join(":");
  const state =
    live && !positions.isError
      ? livePreviewState(frame, data, map.id, currentScore, clock)
      : "noLive";
  const ready = state === "active";
  const showPlayers = ready || state === "noScore";
  const gameMode = showPlayers ? data.game_mode : null;
  const modeMap =
    showPlayers && data.mode_hqs
      ? { ...map, mode_hqs: data.mode_hqs, small: data.small }
      : map;
  const displayedZones = showPlayers
    ? liveZones(zones, modeMap, gameMode)
    : zones;
  const context = {
    role: live ? null : role,
    minute: live ? data?.elapsed : minute,
    slot: options[target],
  };
  const night =
    live &&
    showPlayers &&
    (frame.map.environment === "night" ||
      frame.map.id.toLowerCase().endsWith("_night"));
  const shownScore = live ? (ready ? currentScore : null) : score;
  const plan = sectorPlan(
    modeMap,
    preset,
    team,
    shownScore,
    context.minute,
    !live || gameMode === "warfare"
  );
  const previewZones = preview
    ? [
        ...displayedZones,
        ...previewSectors(plan, team, shownScore, t("sectorTitle")),
      ]
    : zones;
  const players = showPlayers
    ? previewPlayers(
        frame.players,
        map,
        ready ? previewZones.map((z) => displayedZone(z, night)) : [],
        team,
        currentScore,
        context
      )
    : [];
  return {
    live,
    gameMode,
    modeMap,
    displayedZones,
    allowed,
    setMode,
    heat,
    setHeat,
    minute,
    setMinute,
    role,
    setRole,
    options,
    target,
    setTarget: (value, side = team) =>
      setTargets((prev) => ({
        ...prev,
        [map.id + "-" + opposite[side]]: value,
      })),
    owner,
    context,
    ready,
    state,
    night,
    players,
    score: shownScore,
    plan,
    dynamic,
    data,
    status,
    positions,
    killHeat,
    setKillHeat,
    cells: preview && heat ? (killHeat ? data?.kills : data?.heat) : null,
  };
}

export function Activity({ activity: a, roles, map, teams, timed, hasDraft }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const [saving, setSaving] = useState(false);
  const [selection, setSelection] = useState(null);
  const hits = a.players.filter((p) => p.zone);
  const objective = a.data?.objectives?.[a.owner];
  const canConfirm = a.dynamic && a.data?.round && (!a.live || a.ready);
  const point = !a.live
    ? a.target
    : selection?.round === a.data?.round && selection?.owner === a.owner
    ? selection.point
    : objective || "";
  async function confirm() {
    if (!canConfirm || !point || !window.confirm(t("confirmPoint", { point })))
      return;
    setSaving(true);
    try {
      const res = await cmd.SET_GEOFENCE_OBJECTIVE({
        map_id: map.id,
        owner: a.owner,
        round_id: a.data.round,
        objective: point,
      });
      if (res?.failed || res?.result !== true) throw Error();
      setSelection(null);
      await a.status.refetch();
      toast.success(t("pointSaved"));
    } catch {
      toast.error(t("roundFailed"));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Stack gap={1.3}>
      <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
        {a.allowed && hasDraft && (
          <FormControlLabel
            label={t("draftPreview")}
            control={
              <Switch
                size="small"
                checked={a.live}
                onChange={(e) => a.setMode(e.target.checked ? "live" : "sim")}
              />
            }
          />
        )}
        {!a.allowed && (
          <FormControlLabel
            label={t("heat")}
            control={
              <Switch
                size="small"
                checked={a.heat}
                onChange={(e) => a.setHeat(e.target.checked)}
              />
            }
          />
        )}
        {isFakeMode() && (a.live || a.heat || a.dynamic) && (
          <Typography variant="caption" color="warning.main">
            {t("demo")}
          </Typography>
        )}
      </Stack>
      {!a.allowed && (
        <Typography variant="caption">{t("needPermission")}</Typography>
      )}
      {a.live ? (
        !a.ready ? (
          <Alert severity="info">
            {a.positions.isPending || a.status.isPending
              ? t("loading")
              : t(a.state, {
                  total: a.players.length,
                  map:
                    a.positions.data?.map?.map?.pretty_name ||
                    a.positions.data?.map?.map?.id,
                })}
          </Alert>
        ) : (
          <Stack gap={0.7}>
            <Typography variant="body2" fontWeight={650}>
              {a.gameMode[0].toUpperCase() + a.gameMode.slice(1)} · {a.score} ·{" "}
              {a.context.minute} min ·{" "}
              {t("seen", { total: a.players.length, hits: hits.length })}
            </Typography>
            <Typography variant="caption">
              {a.data.seeding ? t("paused") : t("liveHintMap")}
            </Typography>
            {a.gameMode !== "warfare" && a.dynamic && (
              <Typography variant="caption">{t("fixedProtection")}</Typography>
            )}
            {a.modeMap.small && (
              <Typography variant="caption">
                {t(
                  a.modeMap.mode_hqs.allies?.length ? "smallMode" : "noSmallHqs"
                )}
              </Typography>
            )}
            {hits.length > 0 && (
              <Box sx={{ maxHeight: 90, overflow: "auto" }}>
                {hits.map((p) => (
                  <Typography key={p.id} display="block" variant="caption">
                    {p.name} · {p.zone}
                  </Typography>
                ))}
              </Box>
            )}
          </Stack>
        )
      ) : (
        <Stack direction="row" gap={1} flexWrap="wrap">
          <TextField
            size="small"
            select
            label={t("role")}
            value={a.role}
            onChange={(e) => a.setRole(e.target.value)}
            sx={{ flex: "1 1 155px" }}
            SelectProps={{ displayEmpty: true }}
            InputLabelProps={{ shrink: true }}
          >
            <MenuItem value="">{t("regular")}</MenuItem>
            {Object.entries(roles).map(([v, n]) => (
              <MenuItem key={v} value={v}>
                {n}
              </MenuItem>
            ))}
          </TextField>
          {timed && (
            <TextField
              size="small"
              type="number"
              label={t("minute")}
              inputProps={{ min: 0, max: 180 }}
              value={a.minute}
              onChange={(e) =>
                a.setMinute(
                  Math.max(0, Math.min(180, Math.floor(+e.target.value)))
                )
              }
              sx={{ width: 145 }}
            />
          )}
          {a.dynamic && (
            <TextField
              size="small"
              select
              label={t("outer")}
              value={a.target || "unknown"}
              onChange={(e) => a.setTarget(e.target.value)}
              sx={{ flex: "1 1 190px" }}
            >
              {Object.keys(a.options).length !== 1 && (
                <MenuItem value="unknown">{t("unknownTarget")}</MenuItem>
              )}
              {Object.entries(a.options).map(([v, n]) => (
                <MenuItem key={v} value={v}>
                  {v} · HQ {n}
                </MenuItem>
              ))}
            </TextField>
          )}
        </Stack>
      )}
      {canConfirm && (
        <Stack gap={1}>
          <Typography variant="caption">
            {t("actual", {
              team: teams.find(([id]) => id === a.owner)?.[1],
              point: objective || "–",
            })}
          </Typography>
          {!objective && <Alert severity="info">{t("unknownPoint")}</Alert>}
          {a.live && (
            <TextField
              size="small"
              select
              label={t("roundPoint")}
              value={point}
              disabled={saving}
              onChange={(e) =>
                setSelection({
                  round: a.data.round,
                  owner: a.owner,
                  point: e.target.value,
                })
              }
            >
              {Object.entries(a.options).map(([v, n]) => (
                <MenuItem key={v} value={v}>
                  {v} · HQ {n}
                </MenuItem>
              ))}
            </TextField>
          )}
          {point && point !== objective && (
            <Button size="small" disabled={saving} onClick={confirm}>
              {t("usePoint", { point })}
            </Button>
          )}
        </Stack>
      )}
      {a.heat && (
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={a.killHeat}
                onChange={(e) => a.setKillHeat(e.target.checked)}
              />
            }
            label={t("killHeat")}
          />
          <Typography variant="caption">
            {a.status.isError
              ? t("roundFailed")
              : t(a.killHeat ? "killHeatHint" : "heatHint", {
                  count: Object.values(a.cells || {}).reduce(
                    (x, y) => x + y,
                    0
                  ),
                })}
          </Typography>
        </Stack>
      )}
    </Stack>
  );
}
