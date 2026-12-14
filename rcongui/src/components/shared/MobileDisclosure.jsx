import { useId, useState } from "react";
import { Box, Button } from "@mui/material";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { ExpandMore, Tune } from "@mui/icons-material";
import { useTranslation } from "react-i18next";

// Keep the form and queries mounted on close and across screen rotations.
export default function MobileDisclosure({
  label,
  active = 0,
  defaultExpanded = false,
  icon,
  children,
}) {
  const { t } = useTranslation();
  const mobile = useAuroraPhone();
  const [open, setOpen] = useState(defaultExpanded);
  const id = useId();
  return (
    <>
      {mobile && (
        <Button
          fullWidth
          type="button"
          variant="outlined"
          startIcon={icon ?? (label ? null : <Tune />)}
          endIcon={
            <ExpandMore sx={{ transform: open ? "rotate(180deg)" : "none" }} />
          }
          sx={{
            justifyContent: "flex-start",
            textAlign: "left",
            px: 1.5,
            gap: 0.5,
            fontSize: 14,
            bgcolor: "background.paper",
            color: open || active ? "primary.main" : "text.primary",
            mb: 1,
            "& .MuiButton-endIcon": { ml: "auto" },
          }}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          {label ?? t("mobileLive.filters")}
          {active > 0 ? ` · ${active}` : ""}
        </Button>
      )}
      <Box
        id={id}
        sx={{
          display: mobile ? (open ? "grid" : "none") : "contents",
          minWidth: 0,
          gap: 1,
        }}
      >
        {children}
      </Box>
    </>
  );
}
