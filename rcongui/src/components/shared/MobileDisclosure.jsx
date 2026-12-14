import { useId, useState } from "react";
import { Box, Button, useMediaQuery, useTheme } from "@mui/material";
import { ExpandMore, Tune } from "@mui/icons-material";
import { useTranslation } from "react-i18next";

// Keep the form and queries mounted on close and across screen rotations.
export default function MobileDisclosure({ label, active = 0, children }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const small = useMediaQuery(theme.breakpoints.down("md"));
  const mobile = small && theme.frontline?.appearance?.preset === "wardogs";
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      {mobile && (
        <Button
          fullWidth
          type="button"
          variant="outlined"
          startIcon={label ? null : <Tune />}
          endIcon={
            <ExpandMore sx={{ transform: open ? "rotate(180deg)" : "none" }} />
          }
          sx={{
            justifyContent: "flex-start",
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
