import MobileSheet from "./MobileSheet";
import { useState } from "react";
import PhoneSearch from "./PhoneSearch";
import {
  Box,
  Button,
  ButtonBase,
  ListItemButton,
  Typography,
} from "@mui/material";
import {
  CheckRounded,
  ExpandMoreRounded,
  ViewListRounded,
} from "@mui/icons-material";
import { useTranslation } from "react-i18next";

export default function MobileSectionPicker({
  label,
  options,
  value,
  onSelect,
  icon,
  compact = false,
  field = false,
  multiple = false,
  allowCreate = false,
  disabled = false,
  searchable = options.length > 8,
  sx,
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase();
  // A saved role or flag can outlive its catalogue entry. Keep it removable.
  const available = multiple
    ? [
        ...options,
        ...value
          .filter((key) => !options.some((item) => item.value === key))
          .map((key) => ({ value: key, label: String(key) })),
      ]
    : options;
  const canCreate =
    multiple &&
    allowCreate &&
    Boolean(term) &&
    !available.some((item) => item.value === query.trim());
  const shown =
    !searchable || !term
      ? available
      : available.filter(({ label, description, search }) =>
          [label, description, search]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase()
            .includes(term)
        );
  const current = options.find((option) => option.value === value);
  const summary = multiple
    ? [
        ...value
          .slice(0, 2)
          .map(
            (key) =>
              options.find((option) => option.value === key)?.label ?? key
          ),
        ...(value.length > 2 ? ["+" + (value.length - 2)] : []),
      ].join(", ") || "–"
    : current?.label;
  const title = label || t("common.section");
  return (
    <>
      <ButtonBase
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={summary ? title + " · " + summary : title}
        disabled={disabled}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
        sx={{
          width: "100%",
          minHeight: 50,
          px: 1.5,
          py: 1,
          gap: 1.25,
          textAlign: "left",
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: "12px !important",
          ...(compact && {
            width: 44,
            minWidth: 44,
            minHeight: 44,
            p: 0,
            bgcolor: "transparent",
            border: 0,
          }),
          "&.Mui-disabled": { opacity: 0.6 },
          ...sx,
        }}
      >
        <Box sx={{ display: "flex", color: "primary.main" }}>
          {current?.icon ?? icon ?? <ViewListRounded />}
        </Box>
        {compact && (
          <Box
            component="span"
            sx={{
              position: "absolute",
              width: 1,
              height: 1,
              overflow: "hidden",
              clipPath: "inset(50%)",
            }}
          >
            {current?.label}
          </Box>
        )}
        {!compact && (
          <>
            <Box
              component="span"
              sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}
            >
              {field && (
                <Box
                  component="span"
                  sx={{
                    display: "block",
                    fontSize: 13,
                    color: "text.secondary",
                    mb: 0.25,
                  }}
                >
                  {title}
                </Box>
              )}
              <Typography
                component="span"
                sx={{ fontWeight: 650, fontSize: 15 }}
              >
                {summary ?? (field ? "–" : title)}
              </Typography>
            </Box>
            <ExpandMoreRounded color="primary" />
          </>
        )}
      </ButtonBase>
      <MobileSheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        footer={
          multiple && (
            <Box sx={{ display: "flex", gap: 1 }}>
              <Button
                sx={{ minHeight: 48, flex: 1 }}
                disabled={disabled || !value.length}
                onClick={() => onSelect([])}
              >
                {t("common.reset")}
              </Button>
              <Button
                sx={{ minHeight: 48, flex: 1 }}
                variant="contained"
                onClick={() => setOpen(false)}
              >
                {t("mobileLive.done")}
                {value.length ? " · " + value.length : ""}
              </Button>
            </Box>
          )
        }
      >
        {searchable && (
          <PhoneSearch
            label={t(allowCreate ? "mobileLive.searchOrAdd" : "common.search")}
            value={query}
            onChange={setQuery}
            sx={{
              position: "sticky",
              top: 0,
              zIndex: 1,
              bgcolor: "background.paper",
              mb: 1,
              boxShadow: (theme) =>
                "0 0 0 5px " + theme.palette.background.paper,
            }}
          />
        )}
        {canCreate && (
          <Button
            fullWidth
            variant="outlined"
            disabled={disabled}
            onClick={() => {
              onSelect([...value, query.trim()]);
              setQuery("");
            }}
            sx={{ minHeight: 50, mb: 1, overflowWrap: "anywhere" }}
          >
            {t("mobileLive.addValue", { value: query.trim() })}
          </Button>
        )}
        {!shown.length && !canCreate && (
          <Typography sx={{ p: 2 }} color="text.secondary">
            {t("common.noResults")}
          </Typography>
        )}
        {open &&
          shown.map((option) => {
            const selected = multiple
              ? value.includes(option.value)
              : option.value === value;
            return (
              <ListItemButton
                component="button"
                type="button"
                key={option.value}
                selected={selected}
                aria-pressed={multiple ? selected : undefined}
                aria-current={!multiple && selected ? "true" : undefined}
                disabled={disabled || option.disabled}
                onClick={() => {
                  if (multiple) {
                    onSelect(
                      selected
                        ? value.filter((key) => key !== option.value)
                        : [...value, option.value]
                    );
                    return;
                  }
                  setOpen(false);
                  if (!selected) onSelect(option.value);
                }}
                sx={{
                  width: "100%",
                  minHeight: 54,
                  borderRadius: "12px !important",
                  textAlign: "left",
                  overflowWrap: "anywhere",
                  gap: 1.5,
                  color: selected ? "primary.main" : "text.primary",
                }}
              >
                {option.icon}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    sx={{ fontSize: 16, fontWeight: selected ? 700 : 500 }}
                  >
                    {option.label}
                  </Typography>
                  {option.description && (
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{
                        display: "-webkit-box",
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        whiteSpace: "pre-line",
                      }}
                    >
                      {option.description}
                    </Typography>
                  )}
                </Box>
                {selected && <CheckRounded />}
              </ListItemButton>
            );
          })}
      </MobileSheet>
    </>
  );
}
