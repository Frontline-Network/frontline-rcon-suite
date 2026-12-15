import { useId, useState } from "react";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Stack,
  Typography,
  alpha,
} from "@mui/material";
import {
  BackHandRounded,
  BlockRounded,
  DoneRounded,
  ExpandMoreRounded,
  HistoryRounded,
  MoreHorizRounded,
  ShieldOutlined,
} from "@mui/icons-material";
import { visuallyHidden } from "@mui/utils";
import { useTranslation } from "react-i18next";
import { mobilePrimary } from "@/components/shared/AuroraMapHeader";
import MobileSheet from "@/components/shared/MobileSheet";
import PlayerInitials from "@/components/shared/PlayerInitials";
import { PhoneRow } from "@/components/shared/PhoneControls";

function ReportHistory({ original, received, updated, nextStep }) {
  const { t } = useTranslation();
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <ButtonBase
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={id}
        sx={{
          width: "100%",
          minHeight: 54,
          gap: 1.5,
          textAlign: "left",
          py: 1,
        }}
      >
        <HistoryRounded sx={{ color: "text.secondary" }} />
        <Box component="span" sx={{ flex: 1, fontWeight: 600, fontSize: 16 }}>
          {t(
            original
              ? "incidents.detail.historyAndOriginal"
              : "incidents.detail.history"
          )}
        </Box>
        <ExpandMoreRounded
          sx={{ transform: expanded ? "rotate(180deg)" : "none" }}
        />
      </ButtonBase>
      <Box id={id} hidden={!expanded}>
        <Stack spacing={1.25} sx={{ pb: 1.5 }}>
          {original && (
            <Box>
              <Typography color="text.secondary" variant="body2">
                {t("incidents.detail.original")}
              </Typography>
              <Typography
                component="blockquote"
                sx={{ whiteSpace: "pre-wrap", m: 0, mt: 0.5 }}
              >
                {original}
              </Typography>
            </Box>
          )}
          <Box
            component="dl"
            sx={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(0, auto)",
              gap: 1,
              fontSize: 14,
              "& dt": { color: "text.secondary" },
              "& dd": {
                m: 0,
                textAlign: "right",
                fontVariantNumeric: "tabular-nums",
              },
            }}
          >
            <dt>{t("incidents.detail.received")}</dt>
            <dd>{received}</dd>
            <dt>{t("incidents.updated")}</dt>
            <dd>{updated}</dd>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {nextStep}
          </Typography>
        </Stack>
      </Box>
    </>
  );
}

function ReportActions({ isNew, pending, onOperation }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const closeMenu = () => setOpen(false);
  const perform = (operation) => {
    closeMenu();
    onOperation(operation);
  };
  const more = t("incidents.detail.more");
  return (
    <>
      <Stack direction="row" gap={1} alignItems="stretch">
        <Button
          variant="contained"
          startIcon={isNew ? <BackHandRounded /> : <DoneRounded />}
          sx={{
            ...mobilePrimary,
            minHeight: 52,
            flex: 1,
            lineHeight: 1.25,
            px: 1,
            overflowWrap: "anywhere",
          }}
          disabled={pending}
          onClick={() => perform(isNew ? "claim" : "resolved")}
        >
          {t(isNew ? "incidents.actions.claim" : "incidents.actions.resolve")}
        </Button>
        <Button
          variant="outlined"
          color="inherit"
          aria-label={isNew ? more : t("incidents.actions.dismiss")}
          aria-haspopup="dialog"
          sx={{
            "&&&": { minWidth: 54, minHeight: 52, fontSize: 15 },
            borderRadius: "12px !important",
            borderColor: "divider",
            px: 1.5,
          }}
          disabled={pending}
          onClick={() => {
            setConfirm(!isNew);
            setOpen(true);
          }}
        >
          {isNew ? <MoreHorizRounded /> : t("incidents.actions.dismiss")}
        </Button>
      </Stack>
      <MobileSheet
        open={open}
        onClose={closeMenu}
        title={confirm ? t("incidents.dismissConfirmationTitle") : more}
      >
        {confirm ? (
          <Stack gap={1.25} sx={{ px: 1 }}>
            <Typography color="text.secondary">
              {t("incidents.dismissConfirmationBody")}
            </Typography>
            <Button
              color="error"
              variant="contained"
              sx={{ "&&&": { minHeight: 52, fontSize: 16, fontWeight: 700 } }}
              onClick={() => perform("dismissed")}
              disabled={pending}
            >
              {t("incidents.actions.confirmDismiss")}
            </Button>
            <Button
              autoFocus
              color="inherit"
              sx={{ "&&&": { minHeight: 48, fontSize: 16 } }}
              onClick={closeMenu}
            >
              {t("common.cancel")}
            </Button>
          </Stack>
        ) : (
          <Box sx={{ px: 1 }}>
            <PhoneRow
              icon={<DoneRounded />}
              title={t("incidents.actions.resolve")}
              onClick={() => perform("resolved")}
              disabled={pending}
            />
            <PhoneRow
              icon={<BlockRounded />}
              title={t("incidents.actions.dismiss")}
              onClick={() => setConfirm(true)}
              disabled={pending}
              sx={{ color: "error.light", borderBottom: 0 }}
            />
          </Box>
        )}
      </MobileSheet>
    </>
  );
}

export default function PhoneIncidentDetail({
  incident,
  target,
  tone,
  active,
  age,
  received,
  updated,
  nextStep,
  vote,
  mutation,
  onOperation,
  onClose,
}) {
  const { t } = useTranslation();
  const reporter = incident.reporter_name || t("incidents.unknownReporter");
  const isNew = incident.status === "new";
  const original =
    incident.reason && incident.raw_message !== incident.reason
      ? incident.raw_message
      : null;
  const statusColor = tone === "default" ? "text.secondary" : tone + ".light";
  return (
    <MobileSheet
      open
      onClose={onClose}
      title={
        <Stack
          component="span"
          direction="row"
          alignItems="center"
          gap={1.25}
          flexWrap="wrap"
          sx={{ fontSize: 15 }}
        >
          <Box component="span" sx={visuallyHidden}>
            {t(
              active ? "incidents.detail.mobileTitle" : "incidents.detail.panel"
            )}
          </Box>
          <Stack
            component="span"
            direction="row"
            alignItems="center"
            gap={0.75}
            role="status"
            sx={{ color: statusColor, fontWeight: 650 }}
          >
            <Box
              component="span"
              sx={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                bgcolor: "currentColor",
              }}
            />
            {t("incidents.status." + incident.status)}
          </Stack>
          <Box
            component="span"
            sx={{ color: "text.secondary", fontWeight: 400 }}
          >
            {age}
          </Box>
        </Stack>
      }
      footer={
        active && (
          <Box sx={{ px: 0.5 }}>
            {mutation.isError &&
              mutation.variables?.incident.id === incident.id && (
                <Alert severity="error" sx={{ mb: 1 }}>
                  {t("incidents.updateFailed")}
                </Alert>
              )}
            <ReportActions
              key={incident.revision}
              isNew={isNew}
              pending={mutation.isPending}
              onOperation={onOperation}
            />
          </Box>
        )
      }
    >
      <Box sx={{ px: 1 }}>
        <Typography
          component="h3"
          sx={{ fontWeight: 700, fontSize: 23, lineHeight: 1.25, minWidth: 0 }}
        >
          {target || t("incidents.generalReport")}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, fontSize: 15 }}>
          {t("incidents.server", { number: incident.server_number })} ·{" "}
          {t("incidents.sources." + (incident.source || "unknown"))}
        </Typography>
        <Box
          sx={{
            borderRadius: "16px",
            my: 1.75,
            p: 1.75,
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.075),
          }}
        >
          <Stack direction="row" gap={1.25} alignItems="center">
            <PlayerInitials
              player={{
                name: incident.reporter_name,
                player_id: incident.reporter_id || incident.id,
              }}
            />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
                {t("incidents.reporter")}
              </Typography>
              <Typography sx={{ fontSize: 16, fontWeight: 650 }}>
                {reporter}
              </Typography>
            </Box>
          </Stack>
          <Typography
            component="blockquote"
            sx={{
              whiteSpace: "pre-wrap",
              fontSize: 18,
              m: 0,
              mt: 1.25,
              lineHeight: 1.4,
            }}
          >
            <Box component="span" sx={visuallyHidden}>
              {t("incidents.reason")}
            </Box>
            {incident.reason || incident.raw_message || t("incidents.noReason")}
          </Typography>
        </Box>
        {vote}
        <Stack
          direction="row"
          alignItems="center"
          gap={1.5}
          sx={{
            pb: 1.5,
            pt: vote ? 1.5 : 0,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <ShieldOutlined sx={{ color: "text.secondary" }} />
          <Box sx={{ minWidth: 0 }}>
            {incident.assigned_to && (
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
                {t("incidents.assignee")}
              </Typography>
            )}
            <Typography sx={{ fontSize: 16 }}>
              {incident.assigned_to || t("incidents.unassigned")}
            </Typography>
          </Box>
        </Stack>
        <ReportHistory
          original={original}
          received={received}
          updated={updated}
          nextStep={nextStep}
        />
        {!active && (
          <Typography sx={{ pb: 1.5 }} variant="body2" color="text.secondary">
            {t("incidents.detail.completedHint")}
          </Typography>
        )}
      </Box>
    </MobileSheet>
  );
}
