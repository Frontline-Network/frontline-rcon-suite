import { useId, useRef } from "react";
import { Box, Drawer, IconButton, Stack, Typography } from "@mui/material";
import CloseRounded from "@mui/icons-material/CloseRounded";
import { useTranslation } from "react-i18next";

export default function MobileSheet({
  open,
  onClose,
  title,
  children,
  id,
  footer,
  container,
  keepMounted = false,
  closeLabel,
}) {
  const titleId = useId();
  const start = useRef(null);
  const { t } = useTranslation();
  return (
    <Drawer
      anchor="bottom"
      container={container}
      ModalProps={{ keepMounted }}
      // A picker opened from a dialog must stack above that dialog.
      sx={{ zIndex: (theme) => theme.zIndex.modal }}
      open={open}
      onClose={onClose}
      PaperProps={{
        id,
        "data-phone-sheet": true,
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": titleId,
        sx: {
          maxHeight: "min(85dvh, calc(100dvh - env(safe-area-inset-top)))",
          borderRadius: "22px 22px 0 0 !important",
          pb: "calc(12px + env(safe-area-inset-bottom))",
          pl: "max(12px, env(safe-area-inset-left))",
          pr: "max(12px, env(safe-area-inset-right))",
          overflow: "hidden",
        },
      }}
    >
      <Box
        sx={{ flexShrink: 0, touchAction: "none" }}
        onPointerDown={(event) => {
          if (event.target.closest("button")) return;
          start.current = event.clientY;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerUp={(event) => {
          if (start.current !== null && event.clientY - start.current > 54)
            onClose();
          start.current = null;
        }}
      >
        <Box
          sx={{
            width: 44,
            height: 4,
            bgcolor: "text.disabled",
            borderRadius: 3,
            mx: "auto",
            mt: 1,
          }}
        />
        <Stack direction="row" alignItems="center" sx={{ py: 1, pl: 1 }}>
          <Typography
            id={titleId}
            component="h2"
            sx={{
              fontSize: 19,
              fontWeight: 700,
              flex: 1,
              minWidth: 0,
              overflowWrap: "anywhere",
            }}
          >
            {title}
          </Typography>
          <IconButton
            sx={{ width: 44, height: 44 }}
            aria-label={closeLabel || t("common.close")}
            onClick={onClose}
          >
            <CloseRounded />
          </IconButton>
        </Stack>
      </Box>
      <Box
        sx={{
          minWidth: 0,
          overflowWrap: "anywhere",
          overflowY: "auto",
          overscrollBehavior: "contain",
        }}
      >
        {children}
      </Box>
      {footer && <Box sx={{ flexShrink: 0, pt: 1 }}>{footer}</Box>}
    </Drawer>
  );
}
