import MobileSheet from "@/components/shared/MobileSheet";
import { TextField } from "@mui/material";
import { LoginRounded, LogoutRounded } from "@mui/icons-material";
import {phonePanel} from "@/components/shared/PhoneControls";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import MobileHeading from "@/components/shared/MobileHeading";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import { IconButton } from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, LinearProgress, Divider, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { execute, get } from "@/utils/fetchUtils";
import "@/i18n/register-session-event-review";

export default function SessionEventReview() {
  const phone = useAuroraPhone();
  const { t, i18n } = useTranslation();
  const { permissions } = useAuth();
  const has = (key) => permissions?.is_superuser ||
    permissions?.permissions?.some((entry) => entry.permission === key);
  const canInspect = !!has("can_view_player_profile");
  const canResolve = canInspect && !!has("can_run_raw_commands");
  const [journal, setJournal] = useState(null);
  const [approval, setApproval] = useState(null);
  const [note, setNote] = useState("");
  const formatLegacy = (value) =>
    phone && value && /^\d{4}-\d\d-\d\dT/.test(value)
      ? value.replace("T", " · ")
      : value;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const response = await get("get_pending_session_events?limit=50");
      const data = await response.json();
      if (data.failed || data.error || !data.result) throw new Error();
      setJournal(data.result);
      setError("");
    } catch {
      setError(t("sessionEventReview.loadError"));
    }
  }, [t]);
  useEffect(() => { if (canInspect) load(); }, [canInspect, load]);

  async function resolve(row, decision, sessionId, message) {
    const confirmKey = {
      link: "confirmLink",
      create: "confirmCreate",
      discard: "confirmDiscard",
    }[decision];
    if (phone && !message) {
      setError("");
      setNote("");
      setApproval({ row, decision, sessionId, confirmKey });
      return;
    }
    if (!message && !window.confirm(t(`sessionEventReview.${confirmKey}`)))
      return;
    const reason =
      message || window.prompt(t("sessionEventReview.reasonPrompt"));
    if (!reason?.trim()) return;
    setBusy(true);
    try {
      const response = await execute("resolve_pending_session_event", {
        player_id: row.player_id || "", event_kind: row.kind, event_us: row.event_us,
        ...(row.fingerprint ? { fingerprint: row.fingerprint } : {}),
        decision, reason: reason.trim(), ...(sessionId ? { session_id: sessionId } : {}),
      });
      const data = await response.json();
      if (data.failed || data.error || data.result !== true) throw new Error();
      setApproval(null);
      await load();
    } catch {
      setError(t("sessionEventReview.saveError"));
    } finally {
      setBusy(false);
    }
  }

  if (!canInspect) return <Typography>{t("sessionEventReview.noAccess")}</Typography>;
  return (
    <Box
      component="section"
      data-testid="session-event-review"
      sx={{ p: phone ? 0 : 2 }}
    >
      {approval && (
        <MobileSheet
          open
          onClose={() => {
            if (!busy) setApproval(null);
          }}
          title={t(`sessionEventReview.${approval.decision}`, {
            id: approval.sessionId,
          })}
        >
          <Stack gap={2} p={1}>
            <Typography fontWeight={700} sx={{overflowWrap: "anywhere"}}>
              {approval.row.player_name || approval.row.player_id || t("sessionEventReview.unknownIdentity")}
            </Typography>
            <Typography>
              {t(`sessionEventReview.${approval.confirmKey}`)}
            </Typography>
            <TextField
              multiline
              minRows={2}
              required
              label={t("sessionEventReview.reasonPrompt")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            {error && <Alert severity="error">{error}</Alert>}
            <Button
              disabled={busy || !note.trim()}
              color={approval.decision === "discard" ? "error" : "primary"}
              variant="contained"
              onClick={() =>
                resolve(
                  approval.row,
                  approval.decision,
                  approval.sessionId,
                  note
                )
              }
            >
              {t("common.confirm")}
            </Button>
          </Stack>
        </MobileSheet>
      )}{" "}
      <Stack spacing={1.5}>
        {phone ? (
          <MobileHeading
            title={t("sessionEventReview.title")}
            subtitle={t("sessionEventReview.help")}
            trailing={
              <IconButton
                onClick={load}
                disabled={busy}
                aria-label={t("sessionEventReview.refresh")}
              >
                <RefreshRounded />
              </IconButton>
            }
          />
        ) : (
          <>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              gap={1}
            >
              <Typography component="h1" variant="h5">
                {t("sessionEventReview.title")}
              </Typography>
              <Button size="small" onClick={load} disabled={busy}>
                {t("sessionEventReview.refresh")}
              </Button>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {t("sessionEventReview.help")}
            </Typography>
          </>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {!error && !journal && (
          <LinearProgress aria-label={t("sessionEventReview.title")} />
        )}
        {!error && journal?.results.length === 0 && (
          <Typography
            sx={
              phone
                ? { p: 2, bgcolor: "background.paper", borderRadius: "12px" }
                : undefined
            }
          >
            {t("sessionEventReview.empty")}
          </Typography>
        )}
        {journal?.results.map((row) => (
          <Box sx={phone?{...phonePanel,p:1.75,mb:1.5}:undefined} key={row.fingerprint || `${row.kind}:${row.player_id}:${row.event_us}`}>
            {phone ? (
              <Stack direction="row" gap={1.25} alignItems="center">
                <Box sx={{ display: "grid", placeItems: "center", flexShrink: 0, width: 42, height: 42, bgcolor: "action.selected", color: "primary.main", borderRadius: "50%" }}>
                  {(row.event_kind || row.kind) === "connect" ? <LoginRounded /> : <LogoutRounded />}
                </Box>
                <Box sx={{ minWidth: 0, overflowWrap: "anywhere", flex: 1 }}>
                  <Typography fontWeight={700}>
                    {row.player_name || t(`sessionEventReview.${row.event_kind || row.kind}`)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {row.player_name && t(`sessionEventReview.${row.event_kind || row.kind}`) + " · "}
                    {new Date(row.event_time).toLocaleString(i18n.resolvedLanguage, { dateStyle: "medium", timeStyle: "short" })}
                  </Typography>
                </Box>
              </Stack>
            ) : <Divider sx={{ mb: 1 }} />}
            <Stack spacing={1}>
              {phone ? (row.player_id && (
                <Box component="details" sx={{ color: "text.secondary", fontSize: 14, overflowWrap: "anywhere" }}>
                  <Box component="summary" sx={{ minHeight: 44, py: 1.5, cursor: "pointer" }}>
                    {t("sessionEventReview.player")} · …{String(row.player_id).slice(-8)}
                  </Box>
                  <Box sx={{ userSelect: "all", pb: 1 }}>{row.player_id}</Box>
                </Box>
              )) : <>
              <Typography variant="body2"><strong>{t("sessionEventReview.player")} :</strong> {row.player_id || row.player_name || t("sessionEventReview.unknownIdentity")}</Typography>
              <Typography variant="body2"><strong>{t("sessionEventReview.event")}:</strong> {t(`sessionEventReview.${row.event_kind || row.kind}`)} · {new Date(row.event_time).toLocaleString(i18n.resolvedLanguage)}</Typography>
              </>}
              {row.kind === "unidentified" && <Alert severity="warning">{t("sessionEventReview.unidentified")} {row.raw}</Alert>}
              {row.kind === "connect" && !row.identity_exists && <Alert severity="warning">{t("sessionEventReview.missingIdentity")}</Alert>}
              {row.legacy_candidates?.map((candidate) => (
                <Stack
                  key={candidate.id}
                  direction={{ xs: "column", sm: "row" }}
                  alignItems={{ sm: "center" }}
                  gap={1}
                >
                  <Typography variant="body2">
                    {t("sessionEventReview.legacy")}:{" "}
                    {formatLegacy(candidate.start)} –{" "}
                    {formatLegacy(candidate.end) ||
                      t("sessionEventReview.noEnd")}
                  </Typography>
                  {canResolve && (
                    <Button
                      variant={phone ? "contained" : "outlined"}
                      size="small"
                      disabled={busy}
                      onClick={() => resolve(row, "link", candidate.id)}
                    >
                      {t("sessionEventReview.link", { id: candidate.id })}
                    </Button>
                  )}
                </Stack>
              ))}
              {canResolve && (
                <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
                  {row.kind === "connect" && row.identity_exists && (
                    <Button
                      variant="outlined"
                      size="small"
                      disabled={busy}
                      onClick={() => resolve(row, "create")}
                    >
                      {t("sessionEventReview.create")}
                    </Button>
                  )}
                  <Button
                    variant={phone ? "text" : "outlined"}
                    color={phone ? "error" : "primary"}
                    sx={phone ? { alignSelf: "flex-end", minHeight: 44 } : undefined}
                    size="small"
                    disabled={busy}
                    onClick={() => resolve(row, "discard")}
                  >
                    {t("sessionEventReview.discard")}
                  </Button>
                </Stack>
              )}
            </Stack>
          </Box>
        ))}
        {(journal?.more_connects || journal?.more_disconnects || journal?.more_unidentified) && <Typography variant="body2">{t("sessionEventReview.more")}</Typography>}
      </Stack>
    </Box>
  );
}
