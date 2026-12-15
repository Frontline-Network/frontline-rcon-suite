import { logEventLabel } from "@/utils/log-event-label";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, Checkbox, Stack, TextField, Typography } from "@mui/material";
import { CheckCircle, RadioButtonUnchecked } from "@mui/icons-material";
import { useGlobalStore } from "@/stores/global-state";
import { getMapImageSrc } from "@/utils/map-images.mjs";
import { phonePanel } from "@/components/shared/PhoneControls";

export function EventTypeList({ label, options, items, onChange, disabled }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const eventName = (option) =>
    t("mobileLive.eventNames." + option, {
      defaultValue: logEventLabel(option, t),
    });
  // Keep old server values visible and removable if the schema has changed.
  const choices = [...new Set([...options, ...items])].filter((option) =>
    [option, eventName(option)].some((text) =>
      text.toLowerCase().includes(query.trim().toLowerCase())
    )
  );
  return (
    <Box
      component="fieldset"
      sx={{ border: 0, m: 0, p: 0, minWidth: 0, gridColumn: "1 / -1" }}
    >
      <Stack
        component="legend"
        direction="row"
        sx={{
          width: "100%",
          justifyContent: "space-between",
          gap: 1,
          mb: 1,
          p: 0,
        }}
      >
        <Typography fontWeight={650}>{label}</Typography>
        <Typography color="primary.main" sx={{ fontSize: 14 }}>
          {items.length} / {new Set([...options, ...items]).size}
        </Typography>
      </Stack>
      <TextField
        fullWidth
        size="small"
        type="search"
        value={query}
        placeholder={t("common.search")}
        inputProps={{ "aria-label": t("common.search") + " · " + label }}
        onChange={(event) => setQuery(event.target.value)}
      />
      {choices.map((option) => (
        <Stack
          component="label"
          key={option}
          direction="row"
          alignItems="center"
          sx={{
            minHeight: 50,
            borderBottom: "1px solid",
            borderColor: "divider",
            cursor: disabled ? "default" : "pointer",
            fontSize: 14,
          }}
        >
          <Checkbox
            checked={items.includes(option)}
            disabled={disabled}
            icon={<RadioButtonUnchecked />}
            checkedIcon={<CheckCircle />}
            onChange={(_, checked) =>
              onChange(
                checked
                  ? [...items, option]
                  : items.filter((item) => item !== option)
              )
            }
          />
          {eventName(option)}
        </Stack>
      ))}
      {!choices.length && (
        <Typography sx={{ py: 2 }} color="text.secondary">
          {t("common.noResults")}
        </Typography>
      )}
    </Box>
  );
}

export function ScoreboardPreview({ data }) {
  const { t } = useTranslation();
  const match = useGlobalStore((state) => state.gameState);
  const serverName = useGlobalStore((state) => state.serverState?.name);
  if (!match?.current_map || !data?.header_gamestate_enabled) return null;
  const layer = match.current_map;
  const image = data.show_map_image && getMapImageSrc(layer);
  return (
    <Stack
      data-testid="phone-scoreboard-preview"
      sx={{ ...phonePanel, gridColumn: "1 / -1", p: 1.75, gap: 1.25 }}
    >
      <Typography sx={{ fontWeight: 650 }}>
        {t("mobileLive.previewTitle")}
      </Typography>
      <Stack
        direction="row"
        alignItems="end"
        justifyContent="space-between"
        sx={{
          minHeight: 120,
          borderRadius: 3,
          gap: 1.5,
          p: 1.5,
          bgcolor: "#14171d",
          color: "#fff",
          ...(image && {
            backgroundImage: `linear-gradient(180deg,#0a0c1244,#07080bf5), url("${image}")`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }),
        }}
      >
        <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
          {data.header_gamestate_include_server_name && serverName && (
            <Typography fontSize={13}>{serverName}</Typography>
          )}
          <Typography sx={{ fontSize: 22, fontWeight: 700 }}>
            {layer.map?.pretty_name || layer.pretty_name || layer.id}
          </Typography>
        </Box>
        <Box
          sx={{
            fontSize: 32,
            fontWeight: 800,
            whiteSpace: "nowrap",
            lineHeight: 1.2,
          }}
        >
          {match.allied_score ?? "–"} : {match.axis_score ?? "–"}
        </Box>
      </Stack>
      <Stack
        direction="row"
        justifyContent="space-between"
        sx={{ fontSize: 14 }}
      >
        <Box color="info.main">
          {t("mobileLive.allies")} · {match.num_allied_players ?? "–"}
        </Box>
        <Box color="error.main">
          {t("mobileLive.axis")} · {match.num_axis_players ?? "–"}
        </Box>
      </Stack>
    </Stack>
  );
}
