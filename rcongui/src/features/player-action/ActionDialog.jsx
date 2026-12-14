import {
  Alert,
  AlertTitle,
  AppBar,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import Logout from "@mui/icons-material/Logout";
import CloseIcon from "@mui/icons-material/Close";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ArrowBackIosNew from "@mui/icons-material/ArrowBackIosNew";
import AuroraMapHeader, {
  mobileGutters,
  mobilePrimary,
} from "@/components/shared/AuroraMapHeader";
import { useVisibleViewport } from "./useVisibleViewport";
import { ActionForm } from "./ActionForm";
import { useActionDialog } from "@/hooks/useActionDialog";
import { ClientError } from "@/components/shared/ClientError";
import {
  ADMIN_ACTION_RISK,
  requiresSecondConfirmation,
} from "./action-contracts.mjs";

const ActionHeader = ({ title, onClose, compact }) => {
  const { t } = useTranslation();
  if (compact)
    return (
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        sx={{ pl: 2, pr: 1, pt: 1, pb: 0.5 }}
      >
        <Box
          component="h2"
          id="player-action-dialog-title"
          sx={{ m: 0, fontSize: 22, fontWeight: 700, overflowWrap: "anywhere" }}
        >
          {title}
        </Box>
        <IconButton
          aria-label={t("common.close")}
          onClick={onClose}
          sx={{ width: 44, height: 44 }}
        >
          <CloseIcon />
        </IconButton>
      </Stack>
    );
  return (
    <AppBar color="transparent" elevation={0} position="relative">
      <Toolbar sx={{ minHeight: 56 }}>
        <IconButton
          edge="start"
          color="inherit"
          onClick={onClose}
          aria-label={t("common.close")}
          sx={{ minHeight: 44, minWidth: 44 }}
        >
          <CloseIcon />
        </IconButton>
        <Typography
          id="player-action-dialog-title"
          sx={{ ml: 1, flex: 1 }}
          variant="h6"
          component="h2"
        >
          {title}
        </Typography>
      </Toolbar>
    </AppBar>
  );
};

export const ActionDialog = () => {
  const { t } = useTranslation();
  const { state, closeDialog } = useActionDialog();
  const submitRef = useRef();
  const cancelRef = useRef();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [confirmationStep, setConfirmationStep] = useState(false);
  const [recipientCount, setRecipientCount] = useState(0);
  const [translationMode, setTranslationMode] = useState(null);
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("md"));
  const { open, action, recipients } = state;

  const viewport = useVisibleViewport(compact && open);
  const title = action
    ? action.translationKey
      ? t(`${action.translationKey}.name`)
      : action.name
    : "";
  const needsSecondConfirmation = requiresSecondConfirmation(
    action?.safety,
    recipientCount
  );
  const mobileLabel = {
    kick: "mobileLive.kick",
    punish: "mobileLive.punish",
    add_blacklist_record: "mobileLive.ban",
    message_player: "actions.sendMessage.name",
  }[action?.safety?.command];
  const aurora = compact && theme.frontline?.appearance?.preset === "wardogs";
  const singleTarget = compact && recipients?.length === 1;
  const kickName =
    aurora &&
    singleTarget &&
    !needsSecondConfirmation &&
    action?.safety?.command === "kick" &&
    recipients[0]?.name;
  const description = action?.translationKey
    ? t(`${action.translationKey}.description`)
    : action?.description;
  const isCritical = action?.safety?.risk === ADMIN_ACTION_RISK.CRITICAL;

  const danger =
    isCritical || (compact && action?.safety?.risk === ADMIN_ACTION_RISK.HIGH);
  const handleClose = () => {
    setError(null);
    setSuccess(false);
    setLoading(false);
    setConfirmationStep(false);
    setRecipientCount(0);
    setTranslationMode(null);
    closeDialog();
  };

  const handleConfirm = () => {
    if (needsSecondConfirmation && !confirmationStep) {
      setConfirmationStep(true);
      window.requestAnimationFrame(() => cancelRef.current?.focus());
      return;
    }
    submitRef.current?.click();
  };

  const handleSuccess = (nextSuccess) => {
    setSuccess(nextSuccess);
    if (nextSuccess) {
      // A completed request must never keep the destructive-action review
      // warning visible. Success is a terminal dialog state.
      setError(null);
      setConfirmationStep(false);
    }
  };

  useEffect(() => {
    setConfirmationStep(false);
    setRecipientCount(recipients?.length ?? 0);
    setError(null);
    setSuccess(false);
  }, [action, open, recipients]);

  useEffect(() => () => setLoading(false), []);

  const actionHandlers = {
    submitRef,
    setError,
    setSuccess: handleSuccess,
    setLoading,
    closeDialog: handleClose,
  };

  if (!open || !action) return null;

  const content = (
    <>
      {success ? (
        <Alert
          id="player-action-dialog-description"
          severity="success"
          sx={{ mb: 1 }}
        >
          <AlertTitle>{t("common.success")}</AlertTitle>
          {t("actions.actionSucceeded")}
        </Alert>
      ) : (
        <>
          {error ? <ClientError error={error} /> : null}
          {action.deprecated ? (
            <Alert severity="warning" sx={{ mb: 1 }}>
              <AlertTitle>{t("actions.deprecated")}</AlertTitle>
              {t("actions.deprecatedNote")}
            </Alert>
          ) : null}
          {confirmationStep ? (
            <Alert severity={isCritical ? "error" : "warning"} sx={{ mb: 1.5 }}>
              <AlertTitle>{t("actions.secondConfirmationTitle")}</AlertTitle>
              {t("actions.secondConfirmationBody", {
                count: recipientCount,
              })}
            </Alert>
          ) : null}
          {!singleTarget && (
            <Typography
              id="player-action-dialog-description"
              variant="subtitle1"
              sx={{ mb: 1 }}
            >
              {description}
            </Typography>
          )}
          <ActionForm
            targetDescription={singleTarget ? description : null}
            actionHandlers={actionHandlers}
            locked={confirmationStep || loading}
            onTranslationChange={setTranslationMode}
            onRecipientCountChange={setRecipientCount}
            state={state}
          />
        </>
      )}
    </>
  );

  const actions = (
    <Stack
      direction="row"
      gap={1}
      sx={{
        bgcolor: "background.paper",
        borderTop: "1px solid",
        borderColor: "divider",
        flexWrap: "wrap",
        width: "100%",
        justifyContent: "flex-end",
        p: compact ? 2 : 1.25,
        ...(aurora && {
          ...mobileGutters,
          bgcolor: "background.default",
          borderTop: "1px solid",
          borderColor: "divider",
          pt: 1.25,
        }),
        ...(compact && {
          "& .MuiButton-root": {
            minHeight: 50,
            fontSize: 16,
            borderRadius: "11px !important",
          },
        }),
        pb: compact ? "calc(10px + env(safe-area-inset-bottom))" : 1.25,
        position: compact ? "sticky" : "static",
        bottom: 0,
        zIndex: 1,
      }}
    >
      {success ? (
        <Button
          ref={cancelRef}
          variant="contained"
          color="primary"
          onClick={handleClose}
          sx={{ flex: { xs: "1 1 auto", sm: "0 0 auto" }, minHeight: 44 }}
        >
          {t("common.close")}
        </Button>
      ) : (
        <>
          {kickName ? (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ width: "100%" }}
            >
              {description}
            </Typography>
          ) : (
            <Button
              ref={cancelRef}
              variant="outlined"
              color="secondary"
              onClick={() => {
                if (confirmationStep) {
                  setConfirmationStep(false);
                  return;
                }
                handleClose();
              }}
              sx={{ flex: { xs: "1 1 auto", sm: "0 0 auto" }, minHeight: 44 }}
            >
              {confirmationStep ? t("common.back") : t("common.cancel")}
            </Button>
          )}
          <Button
            variant={compact || confirmationStep ? "contained" : "outlined"}
            color={danger ? "error" : "primary"}
            disabled={
              loading || !recipientCount || translationMode === "blocked"
            }
            onClick={handleConfirm}
            startIcon={kickName ? <Logout /> : undefined}
            sx={{
              ...(kickName && {
                width: "100%",
                overflowWrap: "anywhere",
                minWidth: 0,
              }),
              ...(compact && !danger && mobilePrimary),
              ...(aurora &&
                danger && {
                  "&&&:not(:disabled)": {
                    bgcolor: "error.light",
                    color: (theme) =>
                      theme.palette.getContrastText(theme.palette.error.light),
                    fontWeight: 700,
                  },
                }),
              flex: { xs: "1 1 auto", sm: "0 0 auto" },
              minHeight: 44,
            }}
          >
            {loading
              ? t("common.processing")
              : confirmationStep
              ? t("actions.executeFinally")
              : needsSecondConfirmation
              ? t("common.continue")
              : translationMode === "ready"
              ? t("playerLanguages.draft.send")
              : kickName
              ? t("mobileLive.kickNamed", { name: kickName })
              : compact && mobileLabel
              ? t(mobileLabel)
              : action.submitLabelKey
              ? t(action.submitLabelKey)
              : t("common.confirm")}
          </Button>
        </>
      )}
    </Stack>
  );

  // Keep the same form mounted across rotations. MUI menus and the nested
  // template dialog share the modal layer and paint above their parent.
  return (
    <Dialog
      style={viewport}
      sx={
        compact
          ? {
              "& .MuiDialog-container": { alignItems: "flex-end" },
              "&& .MuiDialog-paper.MuiPaper-root": {
                width: "100%",
                maxWidth: "100%",
                m: 0,
                maxHeight: "calc(100% - env(safe-area-inset-top) - 6px)",
                pl: "env(safe-area-inset-left)",
                pr: "env(safe-area-inset-right)",
                borderRadius: "24px 24px 0 0 !important",
                bgcolor: "background.paper",
                ...(aurora && {
                  height: "100%",
                  maxHeight: "100%",
                  p: 0,
                  borderRadius: "0 !important",
                  bgcolor: "background.default",
                  backgroundImage: "none",
                }),
              },
              "& .MuiDialogContent-root": {
                p: aurora ? 0 : 2,
                border: 0,
                overscrollBehavior: "contain",
              },
              "& .MuiInputBase-root, & input, & textarea": { fontSize: 16 },
              "& .MuiButton-root, & .MuiIconButton-root": { minHeight: 44 },
              "& .MuiToolbar-root": { minHeight: 48 },
              "& .MuiDialogActions-root": { border: 0 },
            }
          : undefined
      }
      fullWidth
      maxWidth="sm"
      open={open}
      onClose={handleClose}
      TransitionProps={{ onEntered: () => cancelRef.current?.focus() }}
      aria-labelledby="player-action-dialog-title"
      aria-describedby="player-action-dialog-description"
    >
      {!aurora && (
        <ActionHeader compact={compact} title={title} onClose={handleClose} />
      )}
      <DialogContent dividers>
        {aurora && (
          <AuroraMapHeader title={title} id="player-action-dialog-title">
            <Button
              ref={kickName && !success ? cancelRef : undefined}
              aria-label={t(kickName ? "common.cancel" : "common.close")}
              onClick={handleClose}
              color="inherit"
              startIcon={<ArrowBackIosNew />}
              sx={{ fontSize: 18, textShadow: "inherit", minHeight: 46, px: 1 }}
            >
              {t("mobileLive.actions")}
            </Button>
          </AuroraMapHeader>
        )}
        <Box sx={aurora ? { ...mobileGutters, pt: 1, pb: 2 } : undefined}>
          {content}
        </Box>
      </DialogContent>
      <DialogActions
        sx={{ p: 0, ...(compact && { maxHeight: "40%", overflowY: "auto" }) }}
      >
        {actions}
      </DialogActions>
    </Dialog>
  );
};
