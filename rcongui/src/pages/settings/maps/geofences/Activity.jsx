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
import { isFakeMode } from "@/mirage/demo-data";
import { canUse, liveMapRequest } from "@/pages/views/live-map/api";
import { sampleAge, sampleIsStale } from "@/pages/views/live-map/polling.mjs";
import { opposite, scores } from "./zones.mjs";
import { displayedZone } from "./headquarters.mjs";
import { previewPlayers } from "./features.mjs";
import { sectorPlan, previewSectors } from "./sectors.mjs";

const now = () => performance.now() / 1000;

async function snapshot(map) {
  const start = now();
  if (isFakeMode()) {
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
      map: { id: map.id + "_warfare" },
      players,
      age_seconds: 0,
      received_at_monotonic: now(),
    };
  }
  const { snapshot: frame } = await liveMapRequest("snapshot");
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
  preset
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
  const live = preview && mode === "live" && allowed;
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
    : targets[key] || Object.keys(options)[0] || "";
  const currentScore = (
    team === "allies" ? data?.scores : data?.scores?.slice().reverse()
  )?.join(":");
  const ready = !!(
    live &&
    !positions.isError &&
    data?.round &&
    data.layer === frame?.map?.id &&
    frame.round_start === data.start &&
    scores.includes(currentScore) &&
    !sampleIsStale(sampleAge(frame, clock), frame.collector_interval)
  );
  const context = {
    role: live ? null : role,
    minute: live ? data?.elapsed : minute,
    slot: options[target],
  };
  const night =
    live &&
    ready &&
    (frame.map.environment === "night" ||
      frame.map.id.toLowerCase().endsWith("_night"));
  const shownScore = live ? (ready ? currentScore : null) : score;
  const plan = sectorPlan(map, preset, team, shownScore, context.minute);
  const previewZones = preview
    ? [...zones, ...previewSectors(plan, team, shownScore, t("sectorTitle"))]
    : zones;
  const players = ready
    ? previewPlayers(
        frame.players,
        map,
        previewZones.map((z) => displayedZone(z, night)),
        team,
        currentScore,
        context
      )
    : [];
  return {
    live,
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
    night,
    players,
    score: shownScore,
    plan,
    previewZones,
    dynamic,
    data,
    status,
    positions,
    killHeat,
    setKillHeat,
    cells: preview && heat ? (killHeat ? data?.kills : data?.heat) : null,
  };
}

export function Activity({ activity: a, roles, map, teams, timed }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const [saving, setSaving] = useState(false);
  const hits = a.players.filter((p) => p.zone);
  const objective = a.data?.objectives?.[a.owner];
  const unknown = a.dynamic && a.score === "4:1" && !a.context.slot;
  async function confirm() {
    if (!window.confirm(t("confirmPoint", { point: a.target }))) return;
    setSaving(true);
    try {
      const res = await cmd.SET_GEOFENCE_OBJECTIVE({
        map_id: map.id,
        owner: a.owner,
        round_id: a.data.round,
        objective: a.target,
      });
      if (res?.failed || res?.result !== true) throw Error();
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
        <FormControlLabel
          disabled={!a.allowed}
          label={t("livePreview")}
          control={
            <Switch
              size="small"
              checked={a.live}
              onChange={(e) => a.setMode(e.target.checked ? "live" : "sim")}
            />
          }
        />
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
              : t("noLive")}
          </Alert>
        ) : (
          <Stack gap={0.7}>
            <Typography variant="body2" fontWeight={650}>
              {a.score} · {a.context.minute} min ·{" "}
              {t("seen", { total: a.players.length, hits: hits.length })}
            </Typography>
            <Typography variant="caption">
              {a.data.seeding ? t("paused") : t("liveHintMap")}
            </Typography>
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
              value={a.target}
              onChange={(e) => a.setTarget(e.target.value)}
              sx={{ flex: "1 1 190px" }}
            >
              {Object.entries(a.options).map(([v, n]) => (
                <MenuItem key={v} value={v}>
                  {v} · HQ {n}
                </MenuItem>
              ))}
            </TextField>
          )}
        </Stack>
      )}
      {a.dynamic && (
        <Stack gap={0.5}>
          <Typography variant="caption">
            {t("actual", {
              team: teams.find(([id]) => id === a.owner)?.[1],
              point: objective || "–",
            })}
          </Typography>
          {!a.live && a.data?.round && a.target !== objective && (
            <Button size="small" disabled={saving} onClick={confirm}>
              {t("usePoint", { point: a.target })}
            </Button>
          )}
          {(unknown || (!objective && !a.status.isPending)) && (
            <Alert severity="warning">{t("unknownPoint")}</Alert>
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
