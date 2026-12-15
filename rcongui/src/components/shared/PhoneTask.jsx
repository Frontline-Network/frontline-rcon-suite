import { useState } from "react";
import { Button, Box, IconButton } from "@mui/material";
import { useTranslation } from "react-i18next";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { PhoneRow } from "./PhoneControls";
import MobileSheet from "./MobileSheet";

// Present secondary tasks without pushing the current list or editor away.
// Draft owners stay mounted. This is a close action, never an implicit save.
export default function PhoneTask({
  title,
  icon,
  detail,
  children,
  compact = false,
  disabled = false,
  active = false,
  button = false,
  onDismiss,
  ...rest
}) {
  const phone = useAuroraPhone();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    onDismiss?.();
  };
  if (!phone) return <>{children}</>;
  const props = {
    type: "button",
    "aria-haspopup": "dialog",
    "aria-expanded": open,
    disabled,
    onClick: () => setOpen(true),
  };
  return (
    <>
      {compact ? (
        <IconButton
          {...props}
          aria-label={title}
          sx={{
            width: 46,
            height: 46,
            bgcolor: active ? "action.selected" : "background.paper",
            color: active ? "primary.main" : "text.primary",
            border: "1px solid",
            borderColor: active ? "primary.main" : "divider",
            borderRadius: "13px !important",
          }}
        >
          {icon}
        </IconButton>
      ) : button ? (
        <Button
          {...props}
          startIcon={icon}
          fullWidth
          variant="outlined"
          sx={{ minHeight: 46 }}
        >
          {title}{typeof active === "number" && active > 0 ? " · " + active : ""}
        </Button>
      ) : (
        <PhoneRow
          {...props}
          title={title}
          icon={icon}
          detail={detail}
          {...rest}
        />
      )}
      <MobileSheet
        open={open}
        onClose={close}
        title={title}
        keepMounted
        footer={
          <Button
            type="button"
            fullWidth
            variant="contained"
            sx={{ minHeight: 48 }}
            onClick={close}
          >
            {t("mobileLive.done")}
          </Button>
        }
      >
        <Box
          sx={{
            display: "grid",
            minWidth: 0,
            gap: 1.5,
            px: 0.75,
            py: 1,
            "& > *": { minWidth: 0 },
          }}
        >
          {children}
        </Box>
      </MobileSheet>
    </>
  );
}
