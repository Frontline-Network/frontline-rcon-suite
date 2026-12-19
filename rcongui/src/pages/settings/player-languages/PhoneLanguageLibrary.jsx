import { useState } from "react";
import {
  Badge,
  Box,
  Button,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import { AddRounded, CheckRounded, TuneRounded } from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import {
  templateLabel,
  templateSection,
  translationStatus,
} from "@/features/player-language/templateLabels";
import MobileSheet from "@/components/shared/MobileSheet";
import PhoneSearch from "@/components/shared/PhoneSearch";
import { PhoneRow } from "@/components/shared/PhoneControls";
import { mobilePrimary } from "@/components/shared/AuroraMapHeader";

function FilterOptions({ label, values, current, onChange }) {
  return (
    <Box component="section" sx={{ px: 0.5 }}>
      <Typography
        component="h3"
        color="text.secondary"
        sx={{ fontSize: 14, fontWeight: 600, mb: 0.25 }}
      >
        {label}
      </Typography>
      <Stack direction="row" flexWrap="wrap" gap={0.75}>
        {values.map(([value, name]) => (
          <Button
            key={value}
            type="button"
            aria-pressed={value === current}
            variant="outlined"
            color={value === current ? "primary" : "inherit"}
            onClick={() => onChange(value)}
            startIcon={value === current ? <CheckRounded /> : null}
            sx={{
              minHeight: 44,
              px: 1.25,
              borderColor: value === current ? "primary.main" : "divider",
              bgcolor: value === current ? "action.selected" : "transparent",
              borderRadius: "12px",
            }}
          >
            {name}
          </Button>
        ))}
      </Stack>
    </Box>
  );
}

export default function PhoneLanguageLibrary({
  options,
  group,
  status,
  filter,
  onSelect,
  onCreate,
  disabled,
  query,
  setQuery,
  dirty,
}) {
  const { t } = useTranslation();
  const tr = (key, values) => t("playerLanguages." + key, values);
  const [filters, setFilters] = useState(null);
  const term = query.trim().toLocaleLowerCase();
  const results = options.filter(
    (item) =>
      !term ||
      [templateLabel(item, t), templateSection(item, t), item.source]
        .join(" ")
        .toLocaleLowerCase()
        .includes(term)
  );
  const count = Number(group !== "all") + Number(status !== "all");
  const close = () => setFilters(null);
  const reset = () => {
    filter("all", "all");
    setQuery("");
  };
  return (
    <Stack gap={1.25}>
      <PhoneSearch
        label={tr("searchTemplates")}
        value={query}
        onChange={setQuery}
        disabled={disabled}
        end={
          <IconButton
            type="button"
            aria-label={t("mobileLive.filters")}
            aria-haspopup="dialog"
            disabled={disabled}
            onClick={() => setFilters({ group, status })}
            sx={{ width: 44, height: 44 }}
          >
            <Badge badgeContent={count} color="primary">
              <TuneRounded />
            </Badge>
          </IconButton>
        }
      />
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        flexWrap="wrap"
      >
        <Typography role="status" sx={{ fontSize: 15, fontWeight: 650 }}>
          {tr("templateCount", { count: results.length })}
        </Typography>
        {onCreate && (
          <Button
            startIcon={<AddRounded />}
            disabled={disabled || dirty}
            onClick={onCreate}
            aria-label={tr("createTitle")}
          >
            {tr("create")}
          </Button>
        )}
      </Stack>
      {!!count && (
        <Stack direction="row" flexWrap="wrap" gap={0.75} alignItems="center">
          <Typography sx={{ flex: 1, fontSize: 14 }} color="text.secondary">
            {[group !== "all" && tr(group), status !== "all" && tr(status)]
              .filter(Boolean)
              .join(" · ")}
          </Typography>
          <Button onClick={reset}>{t("common.reset")}</Button>
        </Stack>
      )}
      {!disabled && !results.length && (
        <Stack sx={{ py: 3 }} gap={1} alignItems="center">
          <Typography>{tr("noTemplates")}</Typography>
          <Button onClick={reset}>{t("common.reset")}</Button>
        </Stack>
      )}
      <Box>
        {results.map((item) => {
          const state = translationStatus(item);
          return (
            <PhoneRow
              key={item.key}
              disabled={disabled}
              onClick={() => onSelect(item)}
              sx={{
                px: 0,
                py: 1.5,
                alignItems: "center",
                "& > svg": { color: "text.secondary" },
              }}
              title={templateLabel(item, t)}
              detail={
                <>
                  <Box
                    component="span"
                    sx={{
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {item.source}
                  </Box>
                  <Box
                    component="span"
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0.75,
                      mt: 0.75,
                      flexWrap: "wrap",
                      fontSize: 13,
                    }}
                  >
                    <Box component="span">
                      {t("playerLanguages." + item.group, {
                        defaultValue: templateSection(item, t),
                      })}
                    </Box>
                    ·
                    <Box
                      component="span"
                      sx={{
                        color:
                          state === "ready"
                            ? "success.main"
                            : state === "unused"
                            ? "text.secondary"
                            : "warning.main",
                        fontWeight: 600,
                      }}
                    >
                      {tr(state)}
                    </Box>
                  </Box>
                </>
              }
            />
          );
        })}
      </Box>
      <MobileSheet
        open={!!filters}
        title={t("mobileLive.filters")}
        onClose={close}
      >
        {filters && (
          <Stack gap={2.25} sx={{ px: 0.75 }}>
            <FilterOptions
              label={tr("group")}
              values={["all", "moderation", "automod", "autobalancer", "reports"].map(
                (k) => [k, tr(k)]
              )}
              current={filters.group}
              onChange={(group) => setFilters({ ...filters, group })}
            />
            <FilterOptions
              label={tr("status")}
              values={[
                "all",
                "incomplete",
                "needsReview",
                "ready",
                "unused",
              ].map((k) => [k, tr(k === "all" ? "allStatuses" : k)])}
              current={filters.status}
              onChange={(status) => setFilters({ ...filters, status })}
            />
            <Stack direction="row" gap={1} alignItems="center" sx={{ pb: 0.5 }}>
              <Button
                onClick={() => setFilters({ group: "all", status: "all" })}
                sx={{ minHeight: 44 }}
              >
                {t("common.reset")}
              </Button>
              <Button
                variant="contained"
                sx={{ ...mobilePrimary, flex: 1 }}
                onClick={() => {
                  filter(filters.group, filters.status);
                  close();
                }}
              >
                {t("mobileLive.done")}
              </Button>
            </Stack>
          </Stack>
        )}
      </MobileSheet>
    </Stack>
  );
}
