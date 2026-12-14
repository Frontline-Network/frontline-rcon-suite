import MobileSheet from "./MobileSheet";
import { useState } from "react";
import { Box, ButtonBase, ListItemButton, Typography } from "@mui/material";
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
  sx,
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);
  const title = label || t("common.section");
  return (
    <>
      <ButtonBase
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={title + " · " + (current?.label ?? "")}
        onClick={() => setOpen(true)}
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
            <Typography
              component="span"
              sx={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 15 }}
            >
              {current?.label ?? title}
            </Typography>
            <ExpandMoreRounded color="primary" />
          </>
        )}
      </ButtonBase>
      <MobileSheet open={open} onClose={() => setOpen(false)} title={title}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <ListItemButton
              component="button"
              type="button"
              key={option.value}
              selected={selected}
              aria-current={selected ? "true" : undefined}
              disabled={option.disabled}
              onClick={() => {
                setOpen(false);
                if (!selected) onSelect(option.value);
              }}
              sx={{
                width: "100%",
                minHeight: 54,
                borderRadius: "12px !important",
                textAlign: "left",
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
                  <Typography variant="body2" color="text.secondary">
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
