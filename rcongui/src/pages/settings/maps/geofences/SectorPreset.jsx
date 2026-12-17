import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  Button,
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
import { Dropdown, ScoreButtons } from "./Controls";
import {
  defaultSectors,
  sectorError,
  sectorPlan,
  validMinute,
} from "./sectors.mjs";
import { SectorField } from "./SectorPreview";

export default function SectorPreset({
  map,
  maps,
  presets,
  onApply,
  onClose,
  night,
  initialMode,
  onBack,
}) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const [draft, setDraft] = useState(
    initialMode && initialMode !== presets[map.id]?.mode
      ? { ...defaultSectors, mode: initialMode }
      : presets[map.id] || defaultSectors
  );
  const [all, setAll] = useState(false);
  const settings = useRef(null);
  const content = useRef(null);
  const [score, setScore] = useState("2:2");
  const [minute, setMinute] = useState(0);
  const targets = all ? maps : [map];
  const count = targets.filter((m) => presets[m.id]).length;
  const timed = draft.mode !== "score",
    scored = draft.mode !== "time";
  const error = sectorError(draft);
  const plan = sectorPlan(map, draft, "allies", score, minute);
  const setStage = (key, fields) =>
    setDraft({ ...draft, [key]: { ...draft[key], ...fields } });
  const number = (e) => (e.target.value === "" ? "" : Number(e.target.value));
  const marks = [
    ...new Set([draft.near.minute, draft.far.minute].filter(validMinute)),
  ].sort((a, b) => a - b);
  const limit = Math.min(180, Math.max(30, ...marks, minute));
  function changeMode(mode) {
    // Hidden minute fields must still round-trip through the typed API.
    const next = { ...draft, mode };
    if (mode === "score") {
      for (const key of ["near", "far"]) {
        if (!validMinute(draft[key].minute))
          next[key] = { ...draft[key], minute: defaultSectors[key].minute };
      }
    }
    setDraft(next);
  }
  function apply(remove) {
    if (remove && !window.confirm(t("sectorConfirmRemove", { total: count })))
      return;
    if (
      !remove &&
      all &&
      count &&
      !window.confirm(t("sectorConfirmAll", { total: count }))
    )
      return;
    onApply(targets, remove ? null : draft, score, minute);
  }
  return (
    <Dialog
      open
      fullWidth
      maxWidth="md"
      onClose={onClose}
      aria-labelledby="sector-title"
      sx={{
        "& .MuiDialog-paper": {
          m: { xs: 1, sm: 2 },
          width: "100%",
          maxHeight: "calc(100% - 24px)",
        },
      }}
    >
      <DialogTitle id="sector-title" sx={{ px: { xs: 1.75, sm: 3 }, py: 1.5 }}>
        <Button size="small" onClick={onBack}>
          ‹ {t("presets")}
        </Button>
        <Typography variant="caption" sx={{ ml: 1 }}>
          {t("reviewStep")}
        </Typography>
        <Box>
          {t("frontline." + draft.mode)} · {map.name}
        </Box>
      </DialogTitle>
      <DialogContent ref={content} dividers sx={{ px: { xs: 1.75, sm: 3 } }}>
        <Button
          size="small"
          sx={{ display: { md: "none" }, mb: 1 }}
          onClick={() => settings.current.scrollIntoView({ block: "start" })}
        >
          {t("settingsBelow")}
        </Button>
        <Box
          sx={{
            display: "grid",
            alignItems: "start",
            gridTemplateColumns: {
              xs: "minmax(0,1fr)",
              md: "minmax(0,1.3fr) minmax(0,1fr)",
            },
            gap: 2.5,
          }}
        >
          <Stack
            gap={1.4}
            sx={{ minWidth: 0, position: { md: "sticky" }, top: 0 }}
          >
            <ScoreButtons
              label={t("sectorSim", {
                a: map.allies.toUpperCase(),
                b: map.axis.toUpperCase(),
              })}
              value={score}
              onChange={setScore}
            />
            {score === "2:2" &&
              ["score", "or"].includes(draft.mode) &&
              draft.near.scores.includes("2:2") && (
                <Alert
                  severity="info"
                  icon={false}
                  data-testid="sector-draw-explanation"
                  sx={{ py: 0 }}
                >
                  {t("sectorEarly", {
                    stage: draft.far.scores.includes("2:2") ? 2 : 1,
                  })}
                </Alert>
              )}
            <SectorField
              map={map}
              plan={plan}
              night={night}
              title={t("frontline." + draft.mode)}
            />
            {timed && (
              <Box sx={{ px: 1 }}>
                <Stack
                  direction="row"
                  flexWrap="wrap"
                  alignItems="center"
                  justifyContent="space-between"
                  gap={0.75}
                >
                  <Typography variant="body2" fontWeight={650}>
                    {t("minute")} · {minute}
                  </Typography>
                  <Stack direction="row" gap={0.5}>
                    {[0, ...marks].map((value) => (
                      <Button
                        key={value}
                        size="small"
                        variant={minute === value ? "contained" : "outlined"}
                        sx={{
                          minWidth: 0,
                          px: 1,
                          fontVariantNumeric: "tabular-nums",
                        }}
                        aria-pressed={minute === value}
                        onClick={() => setMinute(value)}
                      >
                        {value} min
                      </Button>
                    ))}
                  </Stack>
                </Stack>
                <Slider
                  aria-label={t("minute")}
                  min={0}
                  max={limit}
                  value={minute}
                  valueLabelDisplay="auto"
                  marks={marks.map((value) => ({ value }))}
                  onChange={(_, v) => setMinute(v)}
                  sx={{ display: "block", mb: 0.5 }}
                />
              </Box>
            )}
            <Typography variant="caption" color="text.secondary">
              {t("sectorHint")}
            </Typography>
          </Stack>
          <Stack
            ref={settings}
            gap={1.75}
            sx={{ minWidth: 0, scrollMarginTop: 2 }}
          >
            <Dropdown
              label={t("sectorMode")}
              value={draft.mode}
              options={["or", "and", "score", "time"].map((k) => [
                k,
                t("sectorModes." + k),
              ])}
              onChange={changeMode}
            />
            {scored && (
              <Typography variant="caption" color="text.secondary">
                {t("sectorOwn")}
              </Typography>
            )}
            {["near", "far"].map((key, i) => (
              <Stack
                key={key}
                gap={1.35}
                data-testid={"sector-stage-" + key}
                sx={{
                  p: 1.5,
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 1.5,
                }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  {i + 1} · {t(key === "near" ? "sectorNear" : "sectorFar")}
                </Typography>
                {timed && (
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label={t("minute")}
                    inputProps={{ min: 1, max: 180 }}
                    value={draft[key].minute}
                    onChange={(e) => setStage(key, { minute: number(e) })}
                  />
                )}
                {scored && (
                  <ScoreButtons
                    label={t("scores")}
                    multiple
                    value={draft[key].scores}
                    onChange={(scores) => setStage(key, { scores })}
                  />
                )}
              </Stack>
            ))}
            <Dropdown
              label={t("action")}
              value={draft.action}
              options={["observe", "warn", "punish"].map((a) => [a, t(a)])}
              onChange={(action) =>
                setDraft({
                  ...draft,
                  action,
                  grace_seconds: action === "punish" ? draft.grace_seconds : 60,
                })
              }
            />
            {draft.action === "punish" && (
              <TextField
                size="small"
                type="number"
                label={t("grace")}
                inputProps={{ min: 10, max: 300 }}
                value={draft.grace_seconds}
                onChange={(e) =>
                  setDraft({ ...draft, grace_seconds: number(e) })
                }
              />
            )}
            {error && <Alert severity="error">{t(error)}</Alert>}
            <Divider />
            <FormControlLabel
              sx={{ m: 0 }}
              label={t("sectorAll", { total: maps.length })}
              control={
                <Switch
                  checked={all}
                  onChange={(e) => setAll(e.target.checked)}
                />
              }
            />
            <Typography variant="caption" color="text.secondary">
              {t("sectorDraft")}
            </Typography>
            <Button
              size="small"
              sx={{ display: { md: "none" } }}
              onClick={() => (content.current.scrollTop = 0)}
            >
              {t("goPreview")}
            </Button>
          </Stack>
        </Box>
      </DialogContent>
      <DialogActions
        sx={{ px: 2, py: 1.4, gap: 1, flexWrap: "wrap" }}
        disableSpacing
      >
        {!!count && (
          <Button sx={{ mr: "auto" }} color="error" onClick={() => apply(true)}>
            {t("sectorRemove", { total: count })}
          </Button>
        )}
        <Button onClick={onClose}>{t("cancelPreset")}</Button>
        <Button
          variant="contained"
          disabled={!!error}
          onClick={() => apply(false)}
        >
          {t(all ? "sectorApplyAll" : "sectorApply", { total: maps.length })}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
