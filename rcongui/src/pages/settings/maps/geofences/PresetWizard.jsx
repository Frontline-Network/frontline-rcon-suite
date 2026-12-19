import { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Slider,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import ChevronRight from "@mui/icons-material/ChevronRight";
import { Dropdown, EntryAction, ScoreButtons } from "./Controls";
import ZoneMap, { MapBadge, MapLegend } from "./ZoneMap";
import SectorPreset from "./SectorPreset";
import NodeAccess from "./NodeAccess";
import { artillery } from "./artillery.mjs";
import { displayedZone } from "./headquarters.mjs";
import { opposite, simulationTarget } from "./zones.mjs";
import { sectorPlan } from "./sectors.mjs";
import { AccessBands, MapWithTracks } from "./SectorPreview";
import {
  frontlines,
  protections,
  presetTitle,
  buildProtection,
  protectionDefaults,
  applyTemplate,
  withHQKills,
} from "./presets.mjs";

const grid = {
  display: "grid",
  gridTemplateColumns: { xs: "minmax(0,1fr)", sm: "repeat(2,minmax(0,1fr))" },
  gap: 1,
};
const actions = { px: 2, py: 1.5, gap: 1, flexWrap: "wrap" };
function Option({ title, hint, selected, onClick, disabled, id }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  return (
    <ButtonBase
      onClick={onClick}
      disabled={disabled}
      data-testid={"choose-" + id}
      sx={{
        border: 1,
        borderRadius: 1.5,
        p: 1.25,
        gap: 1,
        justifyContent: "space-between",
        borderColor: selected ? "primary.main" : "divider",
        textAlign: "left",
        bgcolor: selected ? "action.selected" : "transparent",
        "&:hover,&.Mui-focusVisible": {
          bgcolor: "action.hover",
          borderColor: "primary.main",
        },
      }}
    >
      <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
        <Typography variant="subtitle2" fontWeight={700}>
          {title}
          {selected && (
            <Box
              component="span"
              sx={{ ml: 1, fontSize: 11, color: "primary.main" }}
            >
              ✓ {t("currentRules")}
            </Box>
          )}
        </Typography>
        <Typography component="div" variant="caption" color="text.secondary">
          {hint}
        </Typography>
      </Box>
      {!disabled && <ChevronRight color="primary" fontSize="small" />}
    </ButtonBase>
  );
}

function LayoutPreview({
  config,
  map,
  night,
  objectives,
  title,
  simulation,
  setSimulation,
}) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const { team, score, minute, objective } = simulation;
  const options = objectives[map.id]?.[opposite[team]] || {};
  const target = simulationTarget(options, objective);
  const choices = Object.keys(options).map((o) => [o, o]);
  if (choices.length > 1) choices.unshift(["unknown", t("unknownTarget")]);
  const zones = config.maps[map.id] || [];
  const sectors = config.sector_presets?.[map.id];
  const plan = sectorPlan(map, sectors, team, score, minute);
  const guns = zones.some((z) => z.kind === "artillery")
    ? artillery(map, night)
    : null;
  const timed =
    zones.some((z) => z.open_after_minutes != null) ||
    (sectors && sectors.mode !== "score");
  return (
    <Stack gap={1} sx={{ minWidth: 0, alignSelf: "start" }}>
      <Dropdown
        label={t("pov")}
        value={team}
        options={["allies", "axis"].map((side) => [
          side,
          map[side].toUpperCase(),
        ])}
        onChange={(team) =>
          setSimulation({ ...simulation, team, objective: "" })
        }
      />
      <ScoreButtons
        label={t("score")}
        value={score}
        onChange={(score) => setSimulation({ ...simulation, score })}
      />
      {score === "4:1" && zones.some((z) => z.dynamic_hq) && choices.length > 0 && (
        <Dropdown
          label={t("outer")}
          value={target || "unknown"}
          options={choices}
          onChange={(objective) => setSimulation({ ...simulation, objective })}
        />
      )}
      {timed && (
        <Stack direction="row" alignItems="center" gap={2} sx={{ pr: 1 }}>
          <Typography variant="caption" sx={{ whiteSpace: "nowrap" }}>
            {t("minute")} · {minute}
          </Typography>
          <Slider
            size="small"
            aria-label={t("minute")}
            value={minute}
            max={Math.max(
              30,
              minute,
              sectors?.far.minute || 0,
              ...zones.map((z) => z.open_after_minutes || 0)
            )}
            onChange={(_, minute) => setSimulation({ ...simulation, minute })}
            valueLabelDisplay="auto"
          />
        </Stack>
      )}
      {plan && <AccessBands plan={plan} map={map} />}
      <MapLegend preview ownHQ={zones.some((z) => z.hq)} guns={!!guns} />
      <MapWithTracks plan={plan} map={map}>
        <Box sx={{ position: "relative" }} data-testid="preset-simulation">
          <ZoneMap
            map={map}
            plan={plan}
            night={night}
            zones={zones.map((z) => displayedZone(z, night))}
            team={team}
            score={score}
            tool="preview"
            disabled
            guns={guns}
            context={{ minute, slot: options[target] }}
          />
          <MapBadge map={map} labels={[title]} />
        </Box>
      </MapWithTracks>
    </Stack>
  );
}

const start = { team: "allies", score: "2:2", minute: 0, objective: "" };

export default function PresetWizard({
  map,
  maps,
  config,
  objectives,
  night,
  onApply,
  onSector,
  onDraw,
  onClose,
  shortcut,
  labels,
}) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const [choice, choose] = useState(shortcut ? "current" : null);
  const [rules, setRules] = useState({});
  const [all, setAll] = useState(false);
  const [onlyMissing, setMissing] = useState(false);
  const [killOverride, setKillOverride] = useState(undefined);
  const [nodeOverrides, setNodeOverrides] = useState({});
  const [name, setName] = useState("");
  const [simulation, setSimulation] = useState(start);
  const settings = useRef(null);
  const content = useRef(null);
  const templates = config.templates || [];
  const own = templates.filter((p) => maps.some((m) => m.id === p.map_id));
  const sectors = config.sector_presets || {};
  const configured = !!(config.maps[map.id]?.length || sectors[map.id]);
  const guns = artillery(map);
  const back = () => {
    setSimulation(start);
    choose(null);
    setAll(false);
    setMissing(false);
    setKillOverride(undefined);
    setNodeOverrides({});
  };
  if (!choice)
    return (
      <Dialog
        key="choose"
        open
        fullWidth
        maxWidth="md"
        onClose={onClose}
        aria-labelledby="preset-title"
        sx={{ "& .MuiDialog-paper": { m: 1, width: "100%" } }}
      >
        <DialogTitle id="preset-title" sx={{ py: 1.5 }}>
          <Typography variant="caption" color="primary">
            {t("pickStep")} · {map.name}
          </Typography>
          <Box>{t("chooseGoal")}</Box>
          <Typography component="div" variant="body2" color="text.secondary">
            {t("chooseHint")}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Stack gap={1.5}>
            {[
              [t("special"), protections],
              [t("sectorShort"), frontlines],
            ].map(([heading, ids]) => (
              <Stack key={heading} gap={0.75}>
                <Typography variant="subtitle2" fontWeight={750}>
                  {heading}
                </Typography>
                <Box sx={grid}>
                  {ids.map((id) => {
                    const manual = id === "guns" && !guns;
                    return (
                      <Option
                        key={id}
                        id={id}
                        title={manual ? t("drawGuns") : presetTitle(t, id)}
                        hint={t(manual ? "noGuns" : id + "Desc")}
                        selected={labels.some((l) => l.key === id)}
                        onClick={() => {
                          if (manual) return onDraw();
                          setRules(protectionDefaults(id));
                          choose(id);
                        }}
                      />
                    );
                  })}
                </Box>
              </Stack>
            ))}
            <Stack gap={0.75}>
              <Typography variant="subtitle2" fontWeight={750}>
                {t("ownPresets")}
              </Typography>
              <Box sx={grid}>
                <Option
                  id="create"
                  title={"+ " + t("createTemplate")}
                  disabled={!configured || templates.length >= 32}
                  hint={t(
                    !configured
                      ? "needRules"
                      : templates.length >= 32
                      ? "templateLimit"
                      : "templateHint"
                  )}
                  onClick={() => choose("create")}
                />
                {own.map((item) => (
                  <Option
                    key={item.name}
                    id="custom"
                    title={item.name}
                    selected={labels.some((l) => l.name === item.name)}
                    hint={maps.find((m) => m.id === item.map_id).name}
                    onClick={() => choose(item)}
                  />
                ))}
              </Box>
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>{t("cancelPreset")}</Button>
        </DialogActions>
      </Dialog>
    );

  if (choice === "current" || frontlines.includes(choice)) {
    return (
      <SectorPreset
        map={map}
        maps={maps}
        presets={sectors}
        onBack={back}
        initialMode={choice === "current" ? null : choice}
        onClose={onClose}
        night={night}
        onApply={onSector}
      />
    );
  }
  const creating = choice === "create";
  const custom = typeof choice === "object";
  const source = custom ? maps.find((m) => m.id === choice.map_id) : map;
  const title = creating
    ? t("createTemplate")
    : custom
    ? choice.name
    : presetTitle(t, choice);
  const clean = name.trim();
  const validName =
    clean &&
    !/[\x00-\x1f\x7f]/.test(clean) &&
    !own.some((p) => p.name.toUpperCase() === clean.toUpperCase());
  const gunTitle = t("artillery");
  const template = custom
    ? {
        ...choice,
        zones: withHQKills(choice.zones, killOverride, nodeOverrides),
      }
    : null;
  const portable =
    custom && !!applyTemplate(config, template, source, maps, gunTitle);
  const applyAll = all && (!custom || portable);
  const targets = applyAll ? maps : [map];
  const appliedRules =
    killOverride === undefined
      ? rules
      : { ...rules, punish_hq_kills: killOverride };
  const changes = creating
    ? { config }
    : custom
    ? { config: applyTemplate(config, template, source, targets, gunTitle) }
    : buildProtection(
        config,
        targets,
        choice,
        appliedRules,
        gunTitle,
        onlyMissing,
        nodeOverrides
      );
  const blocked = custom && !changes.config;
  const savedZones = creating
    ? withHQKills(config.maps[map.id] || [], killOverride, nodeOverrides)
    : [];
  const affectedHQs = creating
    ? savedZones.filter((z) => z.hq)
    : custom
    ? targets.flatMap((m) =>
        (changes.config?.maps[m.id] || []).filter((z) => z.hq)
      )
    : changes.affectedHQs || [];
  const protectedCount = affectedHQs.filter((z) => z.punish_hq_kills).length;
  const same =
    !creating &&
    !custom &&
    !changes.error &&
    !changes.added &&
    !changes.updated;
  const error =
    changes.error ||
    (choice === "competitive" && !rules.open_at.length
      ? "mandatoryScore"
      : null) ||
    (creating && !validName ? "templateError" : null);
  const visibleConfig =
    changes.config ||
    (blocked
      ? applyTemplate(config, choice, source, [source], gunTitle)
      : config);
  function apply() {
    if (creating) {
      const item = {
        name: clean,
        map_id: map.id,
        zones: savedZones,
        sectors: sectors[map.id] || null,
      };
      return onApply({ ...config, templates: [...templates, item] }, true);
    }
    if (
      custom &&
      targets.some((m) => config.maps[m.id] || sectors[m.id]) &&
      !window.confirm(t("templateConfirm", { total: targets.length }))
    )
      return;
    if (
      changes.updated &&
      !window.confirm(t("overwriteRules", { total: changes.updated }))
    )
      return;
    onApply(changes.config, false, simulation);
  }
  function remove() {
    if (window.confirm(t("deleteConfirm", { name: choice.name })))
      onApply(
        { ...config, templates: templates.filter((p) => p !== choice) },
        true
      );
  }

  return (
    <Dialog
      key="review"
      open
      fullWidth
      maxWidth="md"
      onClose={onClose}
      aria-labelledby="preset-title"
      sx={{ "& .MuiDialog-paper": { m: 1, width: "100%" } }}
    >
      <DialogTitle id="preset-title" sx={{ py: 1, overflowWrap: "anywhere" }}>
        <Button size="small" onClick={back}>
          ‹ {t("presets")}
        </Button>
        <Typography variant="caption" sx={{ ml: 1 }}>
          {t("reviewStep")}
        </Typography>
        <Box>
          {title} · {blocked ? source.name : map.name}
        </Box>
      </DialogTitle>
      <DialogContent ref={content} dividers sx={{ px: { xs: 1.75, sm: 3 } }}>
        <Button
          size="small"
          sx={{ display: { sm: "none" }, mb: 1 }}
          onClick={() => settings.current.scrollIntoView({ block: "start" })}
        >
          {t("settingsBelow")}
        </Button>
        <Box sx={{ ...grid, gap: 2.5 }}>
          <LayoutPreview
            simulation={simulation}
            setSimulation={setSimulation}
            map={blocked ? source : map}
            config={visibleConfig}
            night={night}
            objectives={objectives}
            title={creating ? clean || t("ownPresets") : title}
          />
          <Stack
            ref={settings}
            gap={1.6}
            sx={{ minWidth: 0, scrollMarginTop: 2 }}
          >
            {creating ? (
              <>
                <Typography variant="body2">{t("templateHint")}</Typography>
                <TextField
                  autoFocus
                  size="small"
                  label={t("templateName")}
                  inputProps={{ maxLength: 50 }}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </>
            ) : custom ? (
              <>
                <Alert severity={blocked ? "info" : "warning"}>
                  {blocked
                    ? t("templateOriginal", { name: source.name })
                    : t("templateReplace")}
                </Alert>
                {!blocked && (
                  <Typography variant="body2">
                    {portable
                      ? t("autoFit")
                      : t("templateOriginal", { name: source.name })}
                  </Typography>
                )}
                <Typography variant="body2">
                  {t("zones")} ·{" "}
                  {visibleConfig.maps[blocked ? source.id : map.id]?.length ||
                    0}
                  {choice.sectors &&
                    " · " + presetTitle(t, choice.sectors.mode)}
                </Typography>
              </>
            ) : (
              <>
                <Typography variant="body2">
                  {t(
                    choice === "public"
                      ? "dynamicHint"
                      : choice === "guns"
                      ? "gunHint"
                      : choice === "competitive"
                      ? "relative"
                      : choice === "event"
                      ? "eventHint"
                      : "always"
                  )}
                </Typography>
                {choice !== "guns" && (
                  <Box sx={{ px: 1 }}>
                    <Typography variant="body2">
                      {t("buffer", { meters: rules.buffer_m })}
                    </Typography>
                    <Slider
                      aria-label={t("buffer", { meters: rules.buffer_m })}
                      value={rules.buffer_m}
                      step={5}
                      max={100}
                      onChange={(_, buffer_m) =>
                        setRules({ ...rules, buffer_m })
                      }
                    />
                    <Typography variant="caption" color="text.secondary">
                      {t("bufferHint")}
                    </Typography>
                  </Box>
                )}
                {choice === "event" && (
                  <TextField
                    type="number"
                    size="small"
                    label={t("delay")}
                    inputProps={{ min: 1, max: 180 }}
                    value={rules.open_after_minutes}
                    onChange={(e) =>
                      setRules({
                        ...rules,
                        open_after_minutes:
                          e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                  />
                )}
                {choice === "competitive" && (
                  <ScoreButtons
                    multiple
                    label={t("scores")}
                    value={rules.open_at}
                    onChange={(open_at) => setRules({ ...rules, open_at })}
                  />
                )}
                <EntryAction
                  value={rules.action}
                  buffer={rules.buffer_m}
                  onChange={(action) =>
                    setRules({
                      ...rules,
                      action,
                      grace_seconds: protectionDefaults(choice).grace_seconds,
                    })
                  }
                />
                {rules.action === "punish" && (
                  <TextField
                    type="number"
                    size="small"
                    label={t("grace")}
                    inputProps={{ min: 10, max: 300 }}
                    value={rules.grace_seconds}
                    onChange={(e) =>
                      setRules({
                        ...rules,
                        grace_seconds:
                          e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                  />
                )}
                <Divider />
                <FormControlLabel
                  label={t("onlyMissing")}
                  control={
                    <Switch
                      checked={onlyMissing}
                      onChange={(e) => setMissing(e.target.checked)}
                    />
                  }
                />
                <Typography variant="caption" color="text.secondary">
                  {t("remain")}
                </Typography>
              </>
            )}
            {affectedHQs.length > 0 && (
              <Stack gap={0.5} data-testid="preset-hq-kills">
                <FormControlLabel
                  label={t("protectKills")}
                  control={
                    <Checkbox
                      checked={protectedCount === affectedHQs.length}
                      indeterminate={
                        protectedCount > 0 &&
                        protectedCount < affectedHQs.length
                      }
                      onChange={(e) => setKillOverride(e.target.checked)}
                    />
                  }
                />
                <Typography variant="caption" fontWeight={650}>
                  {t("killScope", {
                    active: protectedCount,
                    total: affectedHQs.length,
                  })}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t("killHint")}
                </Typography>
                {killOverride !== undefined && (
                  <Button
                    size="small"
                    sx={{ alignSelf: "start" }}
                    onClick={() => setKillOverride(undefined)}
                  >
                    {t("resetKills")}
                  </Button>
                )}
                {map.id.startsWith("wdev_") && (
                  <NodeAccess
                    zones={affectedHQs}
                    onChange={(role, value) =>
                      setNodeOverrides({ ...nodeOverrides, [role]: value })
                    }
                  />
                )}
              </Stack>
            )}
            {!creating && (!custom || portable) && (
              <FormControlLabel
                label={t("sectorAll", { total: maps.length })}
                control={
                  <Switch
                    checked={all}
                    onChange={(e) => setAll(e.target.checked)}
                  />
                }
              />
            )}
            {error && (!creating || name) && (
              <Alert severity="error">
                {changes.map && changes.map.name + " · "}
                {t(error)}
              </Alert>
            )}
            {!error && !custom && !creating && (
              <Alert severity={changes.updated ? "warning" : "info"}>
                {same
                  ? t(onlyMissing ? "completeZones" : "identical")
                  : t("updatedZones", {
                      added: changes.added,
                      updated: changes.updated,
                    })}
              </Alert>
            )}
            <Typography variant="caption" color="text.secondary">
              {t("sectorDraft")}
            </Typography>
            <Button
              size="small"
              sx={{ display: { sm: "none" } }}
              onClick={() => (content.current.scrollTop = 0)}
            >
              {t("goPreview")}
            </Button>
          </Stack>
        </Box>
      </DialogContent>
      <DialogActions sx={actions} disableSpacing>
        {custom && (
          <Button color="error" sx={{ mr: "auto" }} onClick={remove}>
            {t("templateDelete")}
          </Button>
        )}
        <Button onClick={onClose}>{t("cancelPreset")}</Button>
        {!blocked && (
          <Button
            variant="contained"
            disabled={!!error || same}
            onClick={apply}
          >
            {creating
              ? t("createTemplate")
              : t(applyAll ? "sectorApplyAll" : "sectorApply", {
                  total: maps.length,
                })}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
