import PhoneNumberStepper from "@/components/shared/PhoneNumberStepper";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import React, { useMemo, useState } from "react";
import {
  Button,
  ButtonGroup,
  OutlinedInput,
  Slider,
  Stack,
  Typography,
} from "@mui/material";
import RestoreRoundedIcon from "@mui/icons-material/RestoreRounded";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import MapAutocomplete from "@/components/shared/MapAutocomplete";
import { cmd } from "@/utils/fetchUtils";
import {
  PhoneActivityToggle,
  ControlActionBar,
  ControlPageLayout,
  ControlRow,
  ControlSectionHeader,
  RowStatus,
} from "../ControlPageLayout";
import { getMaxValue, getMinValue, getStep } from "../utils";

const clone = (value) => JSON.parse(JSON.stringify(value));

function TimerControl({
  settingKey,
  label,
  value,
  disabled,
  onChange,
  onUseDefault,
  meta,
}) {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  if (phone) {
    const min = getMinValue(settingKey);
    const max = getMaxValue(settingKey);
    const step = getStep(settingKey) || 1;
    return (
      <Stack gap={0.5} sx={{ width: "100%" }}>
        <PhoneNumberStepper
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          label={label}
          value={value}
          onChange={onChange}
        />
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
        >
          <Typography variant="body2" color="text.secondary">
            {meta}
          </Typography>
          <Button
            startIcon={<RestoreRoundedIcon />}
            disabled={disabled}
            onClick={onUseDefault}
            sx={{ alignSelf: "end", minHeight: 44 }}
          >
            {t("settingsPanels.game.default")}
          </Button>
        </Stack>
      </Stack>
    );
  }
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <Slider
        value={Number(value)}
        min={getMinValue(settingKey)}
        max={getMaxValue(settingKey)}
        step={getStep(settingKey)}
        disabled={disabled}
        onChange={(_, next) => onChange(next)}
        aria-label={label}
        size="small"
        sx={{ flex: 1, minWidth: 120 }}
      />
      <OutlinedInput
        value={value}
        type="number"
        size="small"
        disabled={disabled}
        inputProps={{
          min: getMinValue(settingKey),
          max: getMaxValue(settingKey),
          step: getStep(settingKey),
          "aria-label": label,
        }}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (!Number.isNaN(next)) onChange(next);
        }}
        sx={{ width: 72, borderRadius: 0 }}
      />
      <Button
        variant="outlined"
        size="small"
        startIcon={<RestoreRoundedIcon />}
        disabled={disabled}
        onClick={onUseDefault}
        sx={{ borderRadius: 0, whiteSpace: "nowrap" }}
      >
        {t("settingsPanels.game.default")}
      </Button>
    </Stack>
  );
}

function ToggleButtons({ value, onChange, disabled }) {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  if (phone)
    return (
      <PhoneActivityToggle
        label={t("settings.game.dynamicWeatherToggle")}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    );
  return (
    <ButtonGroup
      size="small"
      disabled={disabled}
      sx={{ "& .MuiButton-root": { minWidth: 96, borderRadius: 0 } }}
    >
      <Button
        variant={!value ? "contained" : "outlined"}
        color={!value ? "inherit" : "primary"}
        onClick={() => onChange(false)}
      >
        {t("settingsPanels.camera.inactive")}
      </Button>
      <Button
        variant={value ? "contained" : "outlined"}
        onClick={() => onChange(true)}
      >
        {t("settingsPanels.camera.active")}
      </Button>
    </ButtonGroup>
  );
}

export default function GameControlMatrix({ loaderData }) {
  const phone = useAuroraPhone();
  const { t } = useTranslation();
  const sections = [
    { key: "weather", label: t("settings.game.dynamicWeather") },
    { key: "match", label: t("settings.game.matchTimers") },
    { key: "warmup", label: t("settings.game.warmupTimers") },
  ];
  const initialTimers = useMemo(() => {
    const values = {};
    Object.entries(loaderData.timers.match).forEach(([mode, timer]) => {
      values[`match_${mode}_timer`] = Number(timer.default);
    });
    Object.entries(loaderData.timers.warmup).forEach(([mode, timer]) => {
      values[`warmup_${mode}_timer`] = Number(timer.default);
    });
    return values;
  }, [loaderData.timers]);
  const initialWeather = useMemo(
    () => ({ map_name: loaderData.maps[0]?.id || "", enabled: false }),
    [loaderData.maps]
  );
  const [active, setActive] = useState("weather");
  const [baseline, setBaseline] = useState(() => clone(initialTimers));
  const [draft, setDraft] = useState(() => clone(initialTimers));
  const [weatherBaseline, setWeatherBaseline] = useState(() =>
    clone(initialWeather)
  );
  const [weatherDraft, setWeatherDraft] = useState(() => clone(initialWeather));
  const [timerActions, setTimerActions] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const timerRows = useMemo(
    () => ({
      match: Object.keys(loaderData.timers.match).map((mode) => ({
        key: `match_${mode}_timer`,
        mode,
        title: t("settings.game.matchTimer", {
          mode: t(`views.team.gameModes.${mode}`, { defaultValue: mode }),
        }),
        description:
          mode === "offensive"
            ? t("settings.game.offensiveTimerDescription")
            : t("settings.game.matchTimerDescription"),
        set: cmd.SET_MATCH_TIMER,
        remove: cmd.REMOVE_MATCH_TIMER,
      })),
      warmup: Object.keys(loaderData.timers.warmup).map((mode) => ({
        key: `warmup_${mode}_timer`,
        mode,
        title: t("settings.game.warmupTimer", {
          mode: t(`views.team.gameModes.${mode}`, { defaultValue: mode }),
        }),
        description: t("settings.game.warmupTimerDescription"),
        set: cmd.SET_WARMUP_TIMER,
        remove: cmd.REMOVE_WARMUP_TIMER,
      })),
    }),
    [loaderData.timers, t]
  );

  const weatherDirty =
    JSON.stringify(weatherBaseline) !== JSON.stringify(weatherDraft);
  const dirtyTimerKeys = Object.keys(draft).filter(
    (key) => draft[key] !== baseline[key] || timerActions[key] === "remove"
  );
  const dirtyCount = dirtyTimerKeys.length + (weatherDirty ? 1 : 0);

  const updateTimer = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setTimerActions((current) => ({ ...current, [key]: "set" }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const reset = () => {
    setDraft(clone(baseline));
    setWeatherDraft(clone(weatherBaseline));
    setTimerActions({});
    setErrors({});
  };

  const save = async () => {
    setSaving(true);
    const failed = {};
    if (weatherDirty) {
      try {
        await cmd.SET_DYNAMIC_WEATHER_ENABLED({
          payload: weatherDraft,
          throwRouteError: false,
        });
        setWeatherBaseline(clone(weatherDraft));
      } catch (error) {
        failed.weather = error.message;
      }
    }

    for (const section of ["match", "warmup"]) {
      for (const row of timerRows[section]) {
        if (!dirtyTimerKeys.includes(row.key)) continue;
        try {
          if (timerActions[row.key] === "remove") {
            await row.remove({
              payload: { game_mode: row.mode },
              throwRouteError: false,
            });
          } else {
            await row.set({
              payload: { game_mode: row.mode, length: draft[row.key] },
              throwRouteError: false,
            });
          }
          setBaseline((current) => ({ ...current, [row.key]: draft[row.key] }));
          setTimerActions((current) => ({ ...current, [row.key]: undefined }));
        } catch (error) {
          failed[row.key] = error.message;
        }
      }
    }
    setErrors(failed);
    setSaving(false);
    if (Object.keys(failed).length) {
      toast.error(t("settingsPanels.game.saveFailed"));
    } else {
      toast.success(t("settingsPanels.game.saved"));
    }
  };

  return (
    <>
      <ControlPageLayout
        sections={sections}
        active={active}
        onChange={setActive}
      >
        {active === "weather" ? (
          <>
            {!phone && (
              <ControlSectionHeader
                title={t("settings.game.dynamicWeather")}
                description={t("settings.game.dynamicWeatherDescription")}
              />
            )}
            <ControlRow
              title={t("maps.votemapStatus.selectMap")}
              description={phone ? null : t("settingsPanels.game.mapHelp")}
              value={
                <MapAutocomplete
                  options={loaderData.maps}
                  selected={weatherDraft.map_name}
                  onSelect={(map_name) =>
                    setWeatherDraft((current) => ({ ...current, map_name }))
                  }
                  label={t("maps.votemapStatus.selectMap")}
                  showLabel={!phone}
                />
              }
              meta={phone ? null : t("settingsPanels.game.mapSpecific")}
              status={<RowStatus dirty={weatherDirty} error={errors.weather} />}
            />
            <ControlRow
              title={t("settings.game.dynamicWeatherToggle")}
              description={
                phone ? null : t("settings.game.dynamicWeatherDescription")
              }
              value={
                <ToggleButtons
                  value={weatherDraft.enabled}
                  onChange={(enabled) =>
                    setWeatherDraft((current) => ({ ...current, enabled }))
                  }
                  disabled={saving}
                />
              }
              meta={
                phone
                  ? null
                  : t(
                      weatherDraft.enabled
                        ? "settingsPanels.game.dynamic"
                        : "settingsPanels.game.static"
                    )
              }
              status={<RowStatus dirty={weatherDirty} error={errors.weather} />}
            />
          </>
        ) : (
          <>
            {phone ? (
              <Typography
                sx={{ mt: 1.5 }}
                color="text.secondary"
                variant="body2"
              >
                {t(
                  active === "match"
                    ? "settingsPanels.game.matchHelp"
                    : "settingsPanels.game.warmupHelp"
                )}
              </Typography>
            ) : (
              <ControlSectionHeader
                title={
                  sections.find((section) => section.key === active)?.label
                }
                description={
                  active === "match"
                    ? t("settingsPanels.game.matchHelp")
                    : t("settingsPanels.game.warmupHelp")
                }
              />
            )}
            {timerRows[active].map((row) => {
              const meta =
                timerActions[row.key] === "remove"
                  ? t("settingsPanels.game.serverDefault")
                  : t("settingsPanels.game.minutes", { count: draft[row.key] });
              const dirty =
                draft[row.key] !== baseline[row.key] ||
                timerActions[row.key] === "remove";
              return (
                <ControlRow
                  key={row.key}
                  title={row.title}
                  description={row.description}
                  value={
                    <TimerControl
                      settingKey={row.key}
                      meta={meta}
                      label={row.title}
                      value={draft[row.key]}
                      disabled={saving}
                      onChange={(value) => updateTimer(row.key, value)}
                      onUseDefault={() => {
                        setDraft((current) => ({
                          ...current,
                          [row.key]: initialTimers[row.key],
                        }));
                        setTimerActions((current) => ({
                          ...current,
                          [row.key]: "remove",
                        }));
                        setErrors((current) => ({
                          ...current,
                          [row.key]: undefined,
                        }));
                      }}
                    />
                  }
                  meta={phone ? null : meta}
                  status={<RowStatus dirty={dirty} error={errors[row.key]} />}
                />
              );
            })}
          </>
        )}
      </ControlPageLayout>

      <Stack spacing={0.35} sx={{ mt: 1.25 }}>
        {(!phone || active !== "weather") && (
          <Typography variant="caption" color="text.secondary">
            {t("settings.game.timerExample")}
          </Typography>
        )}
        <Typography variant="caption" color="text.secondary">
          {t("settings.game.changeNote")}
        </Typography>
        {(!phone || active !== "weather") && (
          <Typography variant="caption" color="text.secondary">
            {t("settings.game.removeTimerNote")}
          </Typography>
        )}
      </Stack>
      <ControlActionBar
        dirtyCount={dirtyCount}
        saveDisabled={
          phone &&
          dirtyTimerKeys.some(
            (key) =>
              timerActions[key] !== "remove" &&
              (!Number.isInteger(draft[key]) ||
                draft[key] < getMinValue(key) ||
                draft[key] > getMaxValue(key))
          )
        }
        onReset={reset}
        onSave={save}
        saving={saving}
      />
    </>
  );
}
import "@/i18n/register-settings-panels";
