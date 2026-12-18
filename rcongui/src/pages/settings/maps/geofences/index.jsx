import { useEffect, useState } from "react";
import { isFakeMode } from "@/mirage/demo-data";
import { useGlobalStore } from "@/stores/global-state";
import { currentGeofenceMap } from "./features.mjs";
import { Link, useLoaderData } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { allowed } from "@/features/player-language/api";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  Paper,
  Slider,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import SaveOutlined from "@mui/icons-material/SaveOutlined";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import Flip from "@mui/icons-material/Flip";
import FileCopyOutlined from "@mui/icons-material/FileCopyOutlined";
import Undo from "@mui/icons-material/Undo";
import GridOn from "@mui/icons-material/GridOn";
import CropFree from "@mui/icons-material/CropFree";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import LayersOutlined from "@mui/icons-material/LayersOutlined";
import { cmd } from "@/utils/fetchUtils";
import PageHeader from "@/components/shared/PageHeader";
import useDraftNavigationGuard from "@/hooks/useDraftNavigationGuard";
import {
  mirror,
  newZone,
  opposite,
  zoneAccess,
  uniqueName,
  validationError,
} from "./zones.mjs";
import ZoneMap, { MapBadge, MapLegend } from "./ZoneMap";
import { Dropdown, EntryAction, ScoreButtons } from "./Controls";
import PresetWizard from "./PresetWizard";
import { AccessBands } from "./SectorPreview";
import { updateSectors } from "./sectors.mjs";
import MapViewport from "./MapViewport";
import { Activity, useActivity } from "./Activity";
import {
  applyPreset,
  mapPresets,
  presetTitle,
  hqs,
  withNodeAccess,
} from "./presets.mjs";
import NodeAccess from "./NodeAccess";
import { capturePoints } from "./capture-points.mjs";
import { displayedZone, hqArea, hqSlots, hqZone } from "./headquarters.mjs";
import { nightSpawns } from "./hll-spawns.mjs";
import { artillery, artilleryZone, coversArtillery } from "./artillery.mjs";
import "./copy";

const sides = {
  LEFT_TO_RIGHT: ["west", "east"],
  RIGHT_TO_LEFT: ["east", "west"],
  TOP_TO_BOTTOM: ["north", "south"],
  BOTTOM_TO_TOP: ["south", "north"],
};
const row = {
  direction: "row",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 1,
};
const panel = {
  variant: "outlined",
  component: "section",
  sx: { p: { xs: 1.5, md: 2 }, minWidth: 0, borderRadius: 2 },
};

export default function Geofences() {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const { config, maps, roles = {}, objectives = {} } = useLoaderData();
  const { permissions } = useAuth();
  const [wizard, setWizard] = useState(null);
  const [review, setReview] = useState(false);
  const [saved, setSaved] = useState(config);
  const [draft, setDraft] = useState(config);
  const playing = useGlobalStore((state) => state.gameState?.current_map);
  const current = currentGeofenceMap(maps, playing);
  const enforced = saved.enabled && !saved.dry_run;
  const [follow, setFollow] = useState(true);
  const [mapId, setMapId] = useState(
    () =>
      (enforced && current?.id) ||
      maps.find((m) => config.maps[m.id] || config.sector_presets?.[m.id])
        ?.id ||
      maps[0].id
  );
  const [index, setIndex] = useState(0);
  const [tool, setTool] = useState("grid");
  const [team, setTeam] = useState("allies");
  const [score, setScore] = useState("2:2");
  const [night, setNight] = useState(
    () => enforced && current?.id === mapId && playing?.environment === "night"
  );
  const wide = useMediaQuery("(min-width: 1100px)", { noSsr: true });
  const [showCaps, setShowCaps] = useState(true);
  const [showGuns, setShowGuns] = useState(true);
  const [namePreference, setShowNames] = useState(null);
  const showNames = namePreference ?? wide;
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  useDraftNavigationGuard(dirty);
  const preview = tool === "preview";
  const map = maps.find((m) => m.id === mapId);
  const guns = artillery(map);
  const zones = draft.maps[mapId] || [];
  const zone = zones[index];
  const sectorPresets = draft.sector_presets || {};
  const sectors = sectorPresets[mapId];
  const labels = mapPresets(draft, map, maps, t("artillery"));
  const showGuide = review || (!zones.length && !sectors);
  const activity = useActivity(
    map,
    zones,
    preview,
    team,
    score,
    objectives,
    sectors,
    dirty
  );
  const mapNight = activity.live ? activity.night : night;
  const showReference = !activity.live || activity.gameMode === "warfare";
  const error = validationError(zones);
  const currentId = current?.id;
  const followLive = activity.live && enforced;
  const { setRole } = activity;
  // Follow the same server state as the match header. Hold the editor on
  // unfinished drawings and keep every draft keyed by its original map.
  useEffect(() => {
    if (!currentId || !enforced || wizard || saving || error) return;
    if (!followLive && (!follow || dirty || tool === "move")) return;
    if (followLive && !follow) setFollow(true);
    if (currentId === mapId) return;
    setMapId(currentId);
    setIndex(0);
    setReview(false);
    setRole("");
    setNight(playing?.environment === "night");
  }, [
    currentId,
    enforced,
    wizard,
    saving,
    error,
    followLive,
    follow,
    dirty,
    tool,
    mapId,
    setRole,
    playing?.environment,
  ]);
  const full = zones.length >= 32;
  const teams = ["allies", "axis"].map((id, i) => {
    const direction = sides[map.direction]?.[i];
    return [
      id,
      map[id].toUpperCase() + (direction ? " · " + t(direction) : ""),
    ];
  });
  const missingHQs = hqs(map).filter(
    ([owner, n]) => !zones.some((z) => z.team === opposite[owner] && z.hq === n)
  );
  function addAllHQs() {
    const next = applyPreset(zones, map, missingHQs);
    replaceZones(next);
    setIndex(zones.length);
    setTool("rect");
  }

  function openWizard(step) {
    if (
      error === "empty" &&
      zone &&
      !zone.cells.length &&
      !zone.rectangles.length
    ) {
      if (!window.confirm(t("discardEmpty", { name: zone.name }))) return;
      replaceZones(zones.filter((_, i) => i !== index));
      setIndex(0);
      setTool("grid");
    } else if (error) {
      toast.error(t(error));
      return;
    }
    setWizard(step);
  }

  function applyLayout(
    next,
    libraryOnly = false,
    {
      team: side = "allies",
      score: simulation = "2:2",
      minute = 0,
      objective = "",
    } = {}
  ) {
    setDraft(next);
    setWizard(null);
    setReview(true);
    if (libraryOnly) return;
    const selected =
      next.maps[mapId]?.findIndex((z) =>
        zone?.hq
          ? z.hq === zone.hq && z.team === zone.team
          : z.name === zone?.name
      ) ?? -1;
    setIndex(selected < 0 ? 0 : selected);
    setTeam(side);
    activity.setTarget(objective, side);
    activity.setRole("");
    activity.setMode("sim");
    activity.setHeat(false);
    activity.setMinute(minute);
    setScore(simulation);
    if (tool === "move") setTool("rect");
  }

  function applySectors(targets, value, simulation, minute) {
    applyLayout(
      {
        ...draft,
        sector_presets: updateSectors(sectorPresets, targets, value),
      },
      false,
      { score: simulation, minute }
    );
  }

  function replaceZones(next) {
    const changed = { ...draft.maps };
    if (next.length) changed[mapId] = next;
    else delete changed[mapId];
    setDraft({ ...draft, maps: changed });
  }
  function change(update) {
    if (update.rectangles?.length === 0 && zone.night_rectangle) {
      update = { ...update, night_rectangle: null };
    }
    replaceZones(zones.map((z, i) => (i === index ? { ...z, ...update } : z)));
  }
  function add(next) {
    replaceZones([...zones, next]);
    setIndex(zones.length);
    setTool(next.hq ? "rect" : "grid");
  }
  function remove() {
    if (!window.confirm(t("confirmRemove", { name: zone.name }))) return;
    replaceZones(zones.filter((_, i) => i !== index));
    setIndex(Math.max(0, index - 1));
    setTool("grid");
  }
  function discard() {
    if (!window.confirm(t("confirm"))) return;
    setDraft(saved);
    setReview(false);
    setIndex(0);
    setTool("grid");
  }
  async function save() {
    if (error || saving) return;
    if (draft.enabled && !draft.dry_run && !window.confirm(t("confirmLive")))
      return;
    setSaving(true);
    try {
      const result = await cmd.SET_GEOFENCES(draft);
      if (result?.failed || result?.result !== true) throw new Error();
      setSaved(draft);
      toast.success(t("saved"));
    } catch {
      toast.error(t("failed"));
    } finally {
      setSaving(false);
    }
  }
  const rectangleFull = zone?.rectangles.length >= 32;
  const areaTools = (
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      value={tool}
      onChange={(_, v) => {
        if (v) setTool(v);
      }}
    >
      {[
        ["grid", GridOn],
        ["rect", CropFree],
        ["preview", VisibilityOutlined],
      ].map(([k, Icon]) => (
        <ToggleButton
          key={k}
          value={k}
          sx={{ gap: 0.6, textTransform: "none", px: 1 }}
        >
          <Icon sx={{ fontSize: 17, display: { xs: "none", sm: "block" } }} />
          {t(k)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
  return (
    <Box sx={{ width: "100%", maxWidth: 1470, mx: "auto", pb: 3 }}>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Stack {...row}>
            {activity.allowed && (
              <Button
                component={Link}
                to={
                  "/views/live-map" +
                  (isFakeMode() ? window.location.search : "")
                }
                target={dirty ? "_blank" : undefined}
                rel="noopener noreferrer"
                variant="outlined"
              >
                {t("openLiveMap")}
              </Button>
            )}
            {dirty && (
              <Chip
                label={t("dirty")}
                size="small"
                variant="outlined"
                color="warning"
              />
            )}
            <Button onClick={discard} disabled={!dirty || saving}>
              {t("discard")}
            </Button>
            <Button
              variant="contained"
              startIcon={<SaveOutlined />}
              onClick={save}
              disabled={!dirty || !!error || saving}
            >
              {t("save")}
            </Button>
          </Stack>
        }
      />
      <Stack
        gap={2}
        component="fieldset"
        disabled={saving}
        sx={{ p: 0, m: 0, border: 0, minWidth: 0 }}
      >
        <Paper {...panel}>
          <Stack {...row} gap={2}>
            <Box
              sx={{ minWidth: 190, flex: "1 1 240px", maxWidth: { md: 360 } }}
            >
              <Dropdown
                label={t("map")}
                value={mapId}
                options={maps.map((m) => [
                  m.id,
                  m.name +
                    (draft.maps[m.id]?.length
                      ? " (" + draft.maps[m.id].length + ")"
                      : "") +
                    (sectorPresets[m.id] ? " · " + t("sectorShort") : ""),
                ])}
                onChange={(id) => {
                  if (error) {
                    toast.error(t(error));
                    return;
                  }
                  setFollow(id === currentId);
                  setMapId(id);
                  setReview(false);
                  activity.setRole("");
                  activity.setMode("sim");
                  setNight(false);
                  setIndex(0);
                  if (tool === "move") setTool("grid");
                }}
              />
            </Box>
            {enforced &&
              current &&
              (currentId === mapId ? (
                <Chip
                  size="small"
                  color="success"
                  variant="outlined"
                  label={t("currentMap")}
                />
              ) : (
                <Button
                  disabled={saving || !!error}
                  onClick={() => {
                    setFollow(true);
                    setMapId(currentId);
                    setReview(false);
                    setRole("");
                    setNight(playing?.environment === "night");
                    setIndex(0);
                    if (tool === "move") setTool("grid");
                  }}
                >
                  {t("goToMap", { map: current.name })}
                </Button>
              ))}
            <Button
              data-testid="preset-wizard"
              startIcon={<LayersOutlined />}
              variant="contained"
              sx={{
                backgroundColor: "primary.main",
                color: "primary.contrastText",
                fontWeight: 700,
                "&:hover": { backgroundColor: "primary.light" },
              }}
              onClick={() => openWizard("choose")}
              disabled={saving}
            >
              {t("presets")}
            </Button>
            <Button
              data-testid="sector-preset"
              variant="outlined"
              onClick={() => openWizard("sector")}
              disabled={saving}
            >
              {t("sectorTitle")}
            </Button>
            <FormControlLabel
              control={
                <Switch
                  checked={draft.enabled}
                  onChange={(e) =>
                    setDraft({ ...draft, enabled: e.target.checked })
                  }
                />
              }
              label={t("enabled")}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={draft.dry_run}
                  onChange={(e) =>
                    setDraft({ ...draft, dry_run: e.target.checked })
                  }
                />
              }
              label={t("dry")}
            />
            {draft.enabled && (
              <Chip
                variant="outlined"
                size="small"
                color={draft.dry_run ? "info" : "warning"}
                label={t(draft.dry_run ? "dryHint" : "liveHint")}
              />
            )}
          </Stack>
          <Stack gap={0.75} mt={1} data-testid="geofence-notices">
            <Stack {...row}>
              <Typography variant="subtitle2">{t("messages")}</Typography>
              {allowed(permissions, "can_view_message_templates") && (
                <Button
                  component={Link}
                  size="small"
                  to="/settings/player-languages?template=automod.geofences.join"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("messageTemplates")}
                </Button>
              )}
            </Stack>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "2fr 3fr" },
                columnGap: 3,
                rowGap: 1.5,
              }}
            >
              {[
                ["notify_on_join", "notifyJoin", "notifyJoinHint"],
                ["notify_on_change", "notifyChange", "notifyChangeHint"],
              ].map(([field, label, hint]) => (
                <Stack key={field} gap={0.25}>
                  <FormControlLabel
                    sx={{ m: 0, alignItems: "flex-start" }}
                    control={
                      <Switch
                        size="small"
                        inputProps={{ "aria-describedby": hint }}
                        checked={!!draft[field]}
                        onChange={(e) =>
                          setDraft({ ...draft, [field]: e.target.checked })
                        }
                      />
                    }
                    label={t(label)}
                  />
                  <Box id={hint} sx={{ pl: 5 }}>
                    <Typography variant="body2" color="text.secondary">
                      {t(hint)}
                    </Typography>
                    {field === "notify_on_change" && (
                      <Typography variant="body2" sx={{ mt: 0.5 }}>
                        {t("notifyChangeExample")}
                      </Typography>
                    )}
                  </Box>
                </Stack>
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary">
              {t("messageHint")}
            </Typography>
          </Stack>
          {error && (
            <Alert severity="info" sx={{ mt: 1 }}>
              {t(error)}
            </Alert>
          )}
          {showGuide && (
            <Stack
              mt={1.5}
              gap={0.75}
              data-testid="setup-guide"
              sx={{
                borderLeft: 3,
                borderColor: "primary.main",
                pl: 1.5,
                py: 0.5,
              }}
            >
              <Stack {...row}>
                <Typography variant="subtitle2" fontWeight={750}>
                  {t(
                    review ? (dirty ? "finishStep" : "guideSaved") : "pickStep"
                  )}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t(
                    !review
                      ? "guideStart"
                      : dirty
                      ? "guideReview"
                      : !draft.enabled
                      ? "guideOff"
                      : draft.dry_run
                      ? "guideDry"
                      : "guideLive"
                  )}
                </Typography>
                {review && (
                  <Button
                    size="small"
                    onClick={() => setTool(preview ? "grid" : "preview")}
                  >
                    {t(preview ? "guideEdit" : "guidePreview")}
                  </Button>
                )}
                {review && dirty && (
                  <Button
                    size="small"
                    variant="contained"
                    disabled={!!error || saving}
                    onClick={save}
                  >
                    {t("saveDraft")}
                  </Button>
                )}
                {review && !dirty && !draft.enabled && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() =>
                      setDraft({ ...draft, enabled: true, dry_run: true })
                    }
                  >
                    {t("prepareTest")}
                  </Button>
                )}
              </Stack>
              {review && dirty && (
                <Typography
                  variant="caption"
                  color={
                    draft.enabled && !draft.dry_run
                      ? "warning.main"
                      : "text.secondary"
                  }
                >
                  {t(
                    !draft.enabled
                      ? "guideOff"
                      : draft.dry_run
                      ? "guideDry"
                      : "guideLive"
                  )}
                </Typography>
              )}
            </Stack>
          )}
        </Paper>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "minmax(0,1fr)",
              md: "minmax(0,1fr) minmax(325px,32%)",
            },
            gap: 2,
            alignItems: "start",
          }}
        >
          <Paper {...panel}>
            <Stack gap={1.5}>
              <Stack {...row} justifyContent="space-between">
                <Typography variant="h6" component="h2" fontWeight={750}>
                  {map.name}
                </Typography>
                {areaTools}
              </Stack>
              {(nightSpawns[mapId] || guns !== artillery(map, true)) &&
                !activity.live && (
                  <Stack {...row}>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      color="primary"
                      value={night ? "night" : "day"}
                      onChange={(_, v) => {
                        if (v) setNight(v === "night");
                      }}
                    >
                      <ToggleButton value="day">{t("day")}</ToggleButton>
                      <ToggleButton value="night">{t("night")}</ToggleButton>
                    </ToggleButtonGroup>
                    <Typography variant="caption" color="text.secondary">
                      {t(nightSpawns[mapId] ? "nightSpawn" : "nightGuns")}
                    </Typography>
                  </Stack>
                )}
              <Stack {...row}>
                {teams.map(([k, label]) => (
                  <Chip
                    key={k}
                    size="small"
                    label={label}
                    variant="outlined"
                    color={k === "allies" ? "info" : "warning"}
                  />
                ))}
                <Typography variant="caption" color="text.secondary">
                  {t(
                    preview
                      ? "previewHint"
                      : !zone
                      ? "start"
                      : tool === "move"
                      ? "moveHint"
                      : tool === "grid"
                      ? "gridHint"
                      : "rectHint"
                  )}
                </Typography>
              </Stack>
              {preview && (
                <Stack
                  gap={1.5}
                  direction={{ xs: "column", sm: "row" }}
                  alignItems={{ sm: "flex-end" }}
                >
                  <Box sx={{ flex: 1, width: "100%" }}>
                    <Dropdown
                      label={t("pov")}
                      value={team}
                      options={teams}
                      onChange={setTeam}
                    />
                  </Box>
                  {!activity.live && (
                    <Box sx={{ flex: 1.5, width: "100%" }}>
                      <ScoreButtons
                        value={score}
                        onChange={setScore}
                        label={t("score")}
                      />
                    </Box>
                  )}
                </Stack>
              )}
              {preview && (
                <Activity
                  activity={activity}
                  hasDraft={dirty}
                  roles={roles}
                  map={map}
                  teams={teams}
                  timed={
                    (!!sectors && sectors.mode !== "score") ||
                    zones.some((z) => z.open_after_minutes != null)
                  }
                />
              )}
              {activity.plan && (
                <Stack gap={0.75}>
                  {!preview && (
                    <Typography variant="caption" color="text.secondary">
                      {t("sectorSim", {
                        a: map[team].toUpperCase(),
                        b: map[opposite[team]].toUpperCase(),
                      })}{" "}
                      · {score}
                      {sectors.mode !== "score" &&
                        " · " + activity.minute + " min"}
                    </Typography>
                  )}
                  <AccessBands plan={activity.plan} map={map} />
                </Stack>
              )}
              {!zone && !preview && (
                <Button
                  variant="outlined"
                  startIcon={<AddIcon />}
                  onClick={() => add(newZone(zones, t("zone")))}
                >
                  {t("new")}
                </Button>
              )}
              <MapLegend
                preview={preview}
                nodeOnly={activity.displayedZones.some(
                  (z) =>
                    activity.score &&
                    zoneAccess(z, team, activity.score, activity.context) ===
                      "nodeOnly"
                )}
                showZones={!activity.live || activity.ready}
                ownHQ={activity.displayedZones.some(
                  (z) => z.hq && z.team !== team
                )}
                caps={showReference && showCaps && !!capturePoints[mapId]}
                guns={showReference && showGuns && !!guns}
              />
              <MapViewport
                key={mapId}
                map={map}
                plan={activity.plan}
                badge={
                  <MapBadge
                    map={map}
                    labels={labels.map((l) => l.name || presetTitle(t, l.key))}
                  />
                }
                controls={
                  showReference &&
                  capturePoints[mapId] && (
                    <Stack {...row}>
                      <FormControlLabel
                        control={
                          <Switch
                            size="small"
                            checked={showCaps}
                            onChange={(e) => setShowCaps(e.target.checked)}
                          />
                        }
                        label={t("caps", {
                          total: capturePoints[mapId].length,
                        })}
                      />
                      <FormControlLabel
                        disabled={!showCaps}
                        control={
                          <Switch
                            size="small"
                            checked={showCaps && showNames}
                            onChange={(e) => setShowNames(e.target.checked)}
                          />
                        }
                        label={t("capNames")}
                      />
                      {guns && (
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={showGuns}
                              onChange={(e) => setShowGuns(e.target.checked)}
                            />
                          }
                          label={
                            <Stack
                              direction="row"
                              gap={0.7}
                              alignItems="center"
                            >
                              <Box
                                sx={{
                                  width: 8,
                                  height: 8,
                                  transform: "rotate(45deg)",
                                  bgcolor: "#ffce36",
                                  border: "1px solid #21180b",
                                }}
                              />
                              {t("artillery")} (
                              {guns.axis.length + guns.allies.length})
                            </Stack>
                          }
                        />
                      )}
                    </Stack>
                  )
                }
              >
                <ZoneMap
                  key={mapId + ":" + index + ":" + tool + ":" + night}
                  showCaps={showReference && showCaps}
                  guns={
                    showReference && showGuns ? artillery(map, mapNight) : null
                  }
                  showNames={showNames}
                  map={activity.modeMap}
                  plan={activity.plan}
                  night={mapNight}
                  zones={activity.displayedZones.map((z) =>
                    displayedZone(z, mapNight)
                  )}
                  context={activity.context}
                  players={activity.players}
                  heat={activity.cells}
                  index={index}
                  tool={tool}
                  team={team}
                  score={activity.score}
                  disabled={saving}
                  onChange={(update) => {
                    if (night && zone.night_rectangle) {
                      // Keep the day centre when editing the night view.
                      change({
                        ...update,
                        night_rectangle: update.rectangles[0],
                        rectangles: [
                          zone.rectangles[0],
                          ...update.rectangles.slice(1),
                        ],
                      });
                    } else {
                      change(update);
                    }
                    if (tool === "move") setTool("rect");
                  }}
                />
              </MapViewport>
            </Stack>
          </Paper>
          <Paper {...panel}>
            <Stack gap={2}>
              {sectors && (
                <Stack gap={0.75}>
                  <Typography fontWeight={700} variant="subtitle2">
                    {t("sectorSummary", {
                      mode: t("sectorModes." + sectors.mode),
                    })}
                  </Typography>
                  {["near", "far"].map((stage, i) => (
                    <Typography key={stage} variant="body2">
                      {i + 1} ·{" "}
                      {t(stage === "near" ? "sectorNear" : "sectorFar")}
                      <br />
                      {[
                        sectors.mode !== "time" &&
                          sectors[stage].scores.join(", "),
                        sectors.mode !== "score" &&
                          sectors[stage].minute + " min",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Typography>
                  ))}
                  <Button
                    variant="outlined"
                    size="small"
                    disabled={saving}
                    onClick={() => openWizard("sector")}
                  >
                    {t("sectorTitle")}
                  </Button>
                  <Divider />
                </Stack>
              )}
              {!preview && (
                <>
                  <Stack gap={1} data-testid="hq-protection">
                    <Stack {...row} justifyContent="space-between">
                      <Typography component="h2" variant="h6" fontWeight={750}>
                        {t("hqs")}
                      </Typography>
                      {missingHQs.length > 0 && (
                        <Button
                          size="small"
                          onClick={() => addAllHQs()}
                          disabled={
                            !!error || missingHQs.length + zones.length > 32
                          }
                        >
                          {t("addAll")}
                        </Button>
                      )}
                    </Stack>
                    {teams.map(([owner]) => (
                      <Stack
                        key={owner}
                        direction="row"
                        alignItems="center"
                        gap={0.6}
                      >
                        <Typography
                          variant="body2"
                          sx={{ width: 50, fontWeight: 700 }}
                          color={
                            owner === "allies" ? "info.main" : "warning.main"
                          }
                        >
                          {map[owner].toUpperCase()}
                        </Typography>
                        {hqSlots(map, owner).map((_, i) => {
                          const slot = zones.findIndex(
                            (z) => z.hq === i + 1 && z.team === opposite[owner]
                          );
                          const configured = slot >= 0;
                          const label =
                            map[owner].toUpperCase() + " HQ " + (i + 1);
                          return (
                            <Button
                              key={i}
                              size="small"
                              sx={{ flex: 1, minWidth: 0, px: 0.5 }}
                              variant={
                                slot === index ? "contained" : "outlined"
                              }
                              color={configured ? "primary" : "inherit"}
                              aria-label={label}
                              aria-pressed={slot === index}
                              disabled={!configured && (full || !!error)}
                              onClick={() => {
                                if (configured) {
                                  setIndex(slot);
                                  setTool("rect");
                                } else add(hqZone(zones, map, owner, i + 1));
                              }}
                            >
                              {configured ? "✓ " : "+ "}HQ {i + 1}
                            </Button>
                          );
                        })}
                      </Stack>
                    ))}
                    <Typography variant="caption" color="text.secondary">
                      {t("hqAuto")}
                    </Typography>
                  </Stack>
                  <Divider />
                  <Stack gap={1}>
                    <Typography variant="subtitle2">{t("guns")}</Typography>
                    <Button
                      variant="outlined"
                      size="small"
                      disabled={!!error || full}
                      onClick={() => {
                        add({
                          ...newZone(zones, t("artillery")),
                          kind: "artillery",
                          team: "axis",
                        });
                        setTool("rect");
                      }}
                    >
                      {t("drawGuns")}
                    </Button>
                    <Typography variant="caption" color="text.secondary">
                      {t("drawHint")}
                    </Typography>
                    {guns ? (
                      <>
                        <Stack {...row}>
                          {["allies", "axis"].map((owner) => {
                            const existing = zones.findIndex((z) =>
                              coversArtillery(z, map, owner)
                            );
                            return (
                              <Button
                                key={owner}
                                size="small"
                                variant="outlined"
                                disabled={!!error || (full && existing === -1)}
                                onClick={() => {
                                  if (existing >= 0) setIndex(existing);
                                  else
                                    add(
                                      artilleryZone(
                                        zones,
                                        map,
                                        owner,
                                        t("artillery")
                                      )
                                    );
                                  setShowGuns(true);
                                  setTool("rect");
                                }}
                              >
                                {existing >= 0 ? "✓ " : "+ "}
                                {map[owner].toUpperCase()} {t("artillery")}
                              </Button>
                            );
                          })}
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                          {t("gunHint")}
                        </Typography>
                      </>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        {t("noGuns")}
                      </Typography>
                    )}
                  </Stack>
                  <Divider />
                </>
              )}
              <Stack {...row} justifyContent="space-between">
                <Typography component="h2" variant="h6" fontWeight={750}>
                  {t("zones")} · {zones.length}
                </Typography>
                {!preview && (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddIcon />}
                    disabled={full || !!error}
                    onClick={() => add(newZone(zones, t("zone")))}
                  >
                    {t("new")}
                  </Button>
                )}
              </Stack>
              {!zones.length && (
                <Typography color="text.secondary" variant="body2">
                  {t(sectors ? "sectorOnly" : "unconfigured")}
                </Typography>
              )}
              {preview
                ? activity.displayedZones.map((z, i) => {
                    const state = !activity.score
                      ? "noData"
                      : z.hq && z.team !== team
                      ? "owner"
                      : z.team !== "both" && z.team !== team
                      ? "exempt"
                      : zoneAccess(z, team, activity.score, activity.context);
                    return (
                      <Stack key={i} {...row} justifyContent="space-between">
                        <Typography
                          variant="body2"
                          sx={{ overflowWrap: "anywhere" }}
                        >
                          {z.name}
                        </Typography>
                        <Chip
                          size="small"
                          color={
                            state === "exempt" || state === "noData"
                              ? "default"
                              : state === "blocked"
                              ? "error"
                              : state === "nodeOnly"
                              ? "warning"
                              : "success"
                          }
                          label={t(state)}
                        />
                      </Stack>
                    );
                  })
                : zone && (
                    <>
                      <Dropdown
                        label={t("edit")}
                        value={index}
                        options={zones.map((z, i) => [i, z.name || "–"])}
                        onChange={(i) => {
                          setIndex(i);
                          if (tool === "move") setTool("grid");
                        }}
                      />
                      <TextField
                        size="small"
                        label={t("name")}
                        value={zone.name}
                        inputProps={{ maxLength: 50 }}
                        onChange={(e) => change({ name: e.target.value })}
                        onBlur={() => change({ name: zone.name.trim() })}
                      />
                      {zone.hq ? (
                        <>
                          <Alert severity="info" icon={false}>
                            {t("hqTarget", {
                              team: map[zone.team].toUpperCase(),
                            })}
                          </Alert>
                          <Stack>
                            <FormControlLabel
                              control={
                                <Switch
                                  checked={!!zone.dynamic_hq}
                                  onChange={(e) => {
                                    if (
                                      e.target.checked &&
                                      (zone.open_at.length ||
                                        zone.open_after_minutes != null) &&
                                      !window.confirm(t("replaceRelease"))
                                    )
                                      return;
                                    change(
                                      e.target.checked
                                        ? {
                                            dynamic_hq: true,
                                            open_at: [],
                                            open_after_minutes: null,
                                            grace_seconds: Math.max(
                                              60,
                                              zone.grace_seconds
                                            ),
                                          }
                                        : { dynamic_hq: false }
                                    );
                                  }}
                                />
                              }
                              label={t("dynamicHQ")}
                            />
                            {zone.dynamic_hq && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                              >
                                {t("dynamicHint")}
                              </Typography>
                            )}
                            <Stack {...row} justifyContent="space-between">
                              <Typography variant="body2">
                                {t("buffer", { meters: zone.buffer_m || 0 })}
                              </Typography>
                              <Button
                                size="small"
                                variant={tool === "move" ? "contained" : "text"}
                                onClick={() =>
                                  setTool(tool === "move" ? "rect" : "move")
                                }
                              >
                                {t("reposition")}
                              </Button>
                            </Stack>
                            <Slider
                              disabled={!zone.rectangles.length}
                              min={0}
                              max={100}
                              step={5}
                              value={zone.buffer_m || 0}
                              aria-label={t("buffer", {
                                meters: zone.buffer_m || 0,
                              })}
                              onChange={(_, buffer_m) => change({ buffer_m })}
                            />
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {t("bufferHint")}
                            </Typography>
                            <Button
                              size="small"
                              sx={{ alignSelf: "flex-start" }}
                              onClick={() => {
                                if (!window.confirm(t("confirmRestore")))
                                  return;
                                change(
                                  hqArea(map, opposite[zone.team], zone.hq)
                                );
                                setTool("rect");
                              }}
                            >
                              {t("restoreHQ")}
                            </Button>
                            <FormControlLabel
                              control={
                                <Switch
                                  checked={!!zone.punish_hq_kills}
                                  onChange={(e) =>
                                    change({
                                      punish_hq_kills: e.target.checked,
                                    })
                                  }
                                />
                              }
                              label={t("protectKills")}
                            />
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {t("killHint")}
                            </Typography>
                            {map.id.startsWith("wdev_") && (
                              <NodeAccess
                                zones={[zone]}
                                onChange={(role, value) =>
                                  change(
                                    withNodeAccess(zone, { [role]: value })
                                  )
                                }
                              />
                            )}
                          </Stack>
                        </>
                      ) : (
                        <Dropdown
                          label={t("team")}
                          value={zone.team}
                          options={[["both", t("both")], ...teams]}
                          onChange={(v) => change({ team: v })}
                        />
                      )}
                      <Autocomplete
                        multiple
                        size="small"
                        disableCloseOnSelect
                        options={Object.keys(roles).filter(
                          (r) => !zone.node_roles?.includes(r)
                        )}
                        getOptionLabel={(v) => roles[v] || v}
                        value={zone.exempt_roles || []}
                        onChange={(_, exempt_roles) => change({ exempt_roles })}
                        renderInput={(params) => (
                          <TextField {...params} label={t("roles")} />
                        )}
                      />
                      {!zone.dynamic_hq && (
                        <Stack gap={0.8}>
                          <ScoreButtons
                            multiple
                            label={t("scores")}
                            value={zone.open_at}
                            onChange={(v) => change({ open_at: v })}
                          />
                          <Typography variant="caption" color="text.secondary">
                            {t("relative")}
                          </Typography>
                          <FormControlLabel
                            control={
                              <Switch
                                checked={zone.open_after_minutes != null}
                                onChange={(e) =>
                                  change({
                                    open_after_minutes: e.target.checked
                                      ? 10
                                      : null,
                                  })
                                }
                              />
                            }
                            label={t("timed")}
                          />
                          {zone.open_after_minutes != null && (
                            <TextField
                              type="number"
                              label={t("minute")}
                              size="small"
                              inputProps={{ min: 1, max: 180 }}
                              value={zone.open_after_minutes}
                              onChange={(e) =>
                                change({
                                  open_after_minutes:
                                    e.target.value === ""
                                      ? ""
                                      : Number(e.target.value),
                                })
                              }
                              helperText={t("timeHint")}
                            />
                          )}
                          {!zone.open_at.length &&
                            zone.open_after_minutes == null && (
                              <Typography
                                variant="caption"
                                fontWeight={650}
                                color="warning.main"
                              >
                                {t("always")}
                              </Typography>
                            )}
                        </Stack>
                      )}
                      <Divider />
                      <EntryAction
                        value={zone.action}
                        buffer={zone.hq ? zone.buffer_m : 0}
                        onChange={(action) =>
                          change({
                            action,
                            grace_seconds:
                              validationError([zone]) === "graceError"
                                ? 30
                                : zone.grace_seconds,
                          })
                        }
                      />
                      {zone.action === "punish" && (
                        <TextField
                          label={t("grace")}
                          size="small"
                          type="number"
                          inputProps={{ min: 10, max: 300 }}
                          value={zone.grace_seconds}
                          onChange={(e) =>
                            change({
                              grace_seconds:
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value),
                            })
                          }
                        />
                      )}
                      <Stack gap={0.5}>
                        <Typography variant="body2" color="text.secondary">
                          {t("count", {
                            cells: zone.cells.length,
                            rects: zone.rectangles.length,
                          })}
                        </Typography>
                        <Stack {...row}>
                          <Button
                            size="small"
                            disabled={
                              !zone.cells.length && !zone.rectangles.length
                            }
                            onClick={() =>
                              change({ cells: [], rectangles: [] })
                            }
                          >
                            {t("clear")}
                          </Button>
                          {zone.rectangles.length > 0 && (
                            <Tooltip title={t("undo")}>
                              <IconButton
                                size="small"
                                aria-label={t("undo")}
                                onClick={() =>
                                  change({
                                    rectangles: zone.rectangles.slice(0, -1),
                                  })
                                }
                              >
                                <Undo />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title={t("remove")}>
                            <IconButton
                              size="small"
                              color="error"
                              aria-label={t("remove")}
                              onClick={remove}
                              sx={{ ml: "auto" }}
                            >
                              <DeleteOutline />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </Stack>
                      {error && <Alert severity="info">{t(error)}</Alert>}
                      {full && <Alert severity="info">{t("zoneLimit")}</Alert>}
                      {rectangleFull && (
                        <Alert severity="info">{t("rectLimit")}</Alert>
                      )}
                      {!zone.hq && (
                        <>
                          <Divider />
                          <Stack alignItems="start">
                            <Button
                              size="small"
                              startIcon={<FileCopyOutlined />}
                              disabled={full || !!error}
                              onClick={() =>
                                add({
                                  ...zone,
                                  name: uniqueName(zones, zone.name),
                                })
                              }
                            >
                              {t("duplicate")}
                            </Button>
                            <Tooltip title={t("mirrorHint")}>
                              <span>
                                <Button
                                  size="small"
                                  startIcon={<Flip />}
                                  disabled={full || !!error}
                                  onClick={() =>
                                    add(
                                      mirror(
                                        zone,
                                        map.orientation === "horizontal",
                                        uniqueName(zones, zone.name)
                                      )
                                    )
                                  }
                                >
                                  {t("mirror")}
                                </Button>
                              </span>
                            </Tooltip>
                          </Stack>
                        </>
                      )}
                    </>
                  )}
            </Stack>
          </Paper>
        </Box>
      </Stack>
      {wizard && (
        <PresetWizard
          map={map}
          maps={maps}
          night={night}
          labels={labels}
          shortcut={wizard === "sector"}
          config={draft}
          objectives={objectives}
          onClose={() => setWizard(null)}
          onSector={applySectors}
          onApply={applyLayout}
          onDraw={() => {
            setWizard(null);
            if (full || error) return toast.error(t(error || "zoneLimit"));
            add({
              ...newZone(zones, t("artillery")),
              kind: "artillery",
              team: "axis",
            });
          }}
        />
      )}
    </Box>
  );
}
