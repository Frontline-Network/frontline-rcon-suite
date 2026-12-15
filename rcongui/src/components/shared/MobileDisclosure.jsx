import PhoneTask from "@/components/shared/PhoneTask";
import { useId, useState } from "react";
import { Box, Button } from "@mui/material";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { ExpandMore, Tune } from "@mui/icons-material";
import { useTranslation } from "react-i18next";

// Keep the form and queries mounted on close and across screen rotations.
export default function MobileDisclosure({
  sheet = false,
  label,
  leading,
  active = 0,
  defaultExpanded = false,
  icon,
  children,
}) {
  const { t } = useTranslation();
  const mobile = useAuroraPhone();
  const [open, setOpen] = useState(defaultExpanded);
  const id = useId();
  if (mobile && sheet && leading)
    return (
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1fr) 46px",
          gap: 1,
          alignItems: "center",
        }}
      >
        {leading}
        <PhoneTask
          title={label || t("mobileLive.filters")}
          compact
          active={active}
          icon={icon ?? <Tune />}
        >
          {children}
        </PhoneTask>
      </Box>
    );
  const trigger = mobile && (
    <Button
      fullWidth
      type="button"
      variant="outlined"
      aria-label={
        leading
          ? (label || t("mobileLive.filters")) + (active ? " · " + active : "")
          : undefined
      }
      startIcon={leading ? undefined : icon ?? (label ? null : <Tune />)}
      endIcon={
        !leading && (
          <ExpandMore sx={{ transform: open ? "rotate(180deg)" : "none" }} />
        )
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
        ...(leading && {
          minWidth: 44,
          minHeight: 46,
          justifyContent: "center",
          p: 0,
          mb: 0,
          position: "relative",
        }),
      }}
      aria-expanded={open}
      aria-controls={id}
      onClick={() => setOpen(!open)}
    >
      {leading ? (
        <>
          {icon ?? <Tune />}
          {active > 0 && (
            <Box
              component="span"
              sx={{
                position: "absolute",
                top: 4,
                right: 4,
                width: 7,
                height: 7,
                borderRadius: "50%",
                bgcolor: "primary.main",
              }}
            />
          )}
        </>
      ) : (
        <>
          {label ?? t("mobileLive.filters")}
          {active > 0 ? ` · ${active}` : ""}
        </>
      )}
    </Button>
  );
  return (
    <>
      {leading ? (
        <Box
          sx={
            mobile && leading
              ? {
                  display: "grid",
                  gridTemplateColumns: "minmax(0,1fr) 46px",
                  alignItems: "center",
                  gap: 1,
                  mb: 1,
                }
              : { display: "contents" }
          }
        >
          {leading}
          {trigger}
        </Box>
      ) : (
        trigger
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
