import useAuroraPhone from "@/hooks/useAuroraPhone";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  IconButton,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { execute, get } from "@/utils/fetchUtils";
import "@/i18n/register-blacklist-sync-review";

export default function BlacklistSyncReview() {
  const { t, i18n } = useTranslation();
  const phone = useAuroraPhone();
  const { permissions } = useAuth();
  const has = (key) => permissions?.is_superuser ||
    permissions?.permissions?.some((entry) => entry.permission === key);
  const canInspect = !!has("can_view_blacklists");
  const canReview = !!has("can_change_blacklists");
  const [journal, setJournal] = useState({ total: 0, results: [] });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const response = await get("get_blacklist_sync_reviews?limit=50");
      const data = await response.json();
      if (data.failed || data.error || !data.result) throw new Error();
      setJournal(data.result);
      setLoaded(true);
      setError("");
    } catch {
      setError(t("blacklistSyncReview.loadError"));
    }
  }, [t]);
  useEffect(() => { if (canInspect) load(); }, [canInspect, load]);

  async function acknowledge(row) {
    if (!window.confirm(t("blacklistSyncReview.confirmPrompt"))) return;
    setBusy(true);
    try {
      const response = await execute("acknowledge_blacklist_sync_review", { delivery_id: row.id });
      const data = await response.json();
      if (data.failed || data.error || data.result !== true) throw new Error();
      await load();
    } catch {
      setError(t("blacklistSyncReview.saveError"));
    } finally {
      setBusy(false);
    }
  }

  if (!canInspect) return null;
  return (
    <Box component="section" data-testid="blacklist-sync-review" sx={phone ? { borderBottom: 1, borderColor: "divider", pb: 0.5 } : { border: 1, borderColor: "divider", p: 2 }}>
      <Stack spacing={1.5}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          gap={1}
        >
          <Typography variant={phone ? "body2" : "subtitle1"} fontWeight={phone && !journal.results.length ? 500 : 700} color={phone && !journal.results.length ? "text.secondary" : undefined}>
            {phone && !error && !journal.results.length
              ? loaded
                ? t("blacklistSyncReview.empty")
                : t("common.loading")
              : t("blacklistSyncReview.title")}
          </Typography>
          {phone ? (
            <IconButton
              aria-label={t("blacklistSyncReview.refresh")}
              onClick={load}
              disabled={busy}
              sx={{ width: 44, height: 44 }}
            >
              <RefreshRounded />
            </IconButton>
          ) : (
            <Button size="small" onClick={load} disabled={busy}>
              {t("blacklistSyncReview.refresh")}
            </Button>
          )}
        </Stack>
        {(!phone || !!journal.results.length) && (
          <Typography variant="body2" color="text.secondary">
            {t("blacklistSyncReview.help")}
          </Typography>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {!phone && !error && journal.results.length === 0 && (
          <Typography variant="body2">
            {t("blacklistSyncReview.empty")}
          </Typography>
        )}
        {journal.results.map((row) => (
          <Box key={row.id}>
            <Divider sx={{ mb: 1 }} />
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" gap={1}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2"><strong>{t("blacklistSyncReview.operation")}:</strong> {row.command} · {new Date(row.updated_at).toLocaleString(i18n.resolvedLanguage)}</Typography>
                <Typography variant="body2">{t(
                  row.review_kind === "hllv_ownership" ? "blacklistSyncReview.hllvOwnership" :
                    row.review_kind === "hllv_identity" ? "blacklistSyncReview.hllvIdentity" :
                      row.reason?.startsWith("overlapping") ? "blacklistSyncReview.overlap" :
                        "blacklistSyncReview.uncertain"
                )}</Typography>
                <details><summary>{t("blacklistSyncReview.details")}</summary><Box component="pre" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(row.payload, null, 2)}</Box></details>
              </Box>
              {canReview && <Button variant="outlined" size="small" disabled={busy} onClick={() => acknowledge(row)}>{t("blacklistSyncReview.confirm")}</Button>}
            </Stack>
          </Box>
        ))}
        {journal.total > journal.results.length && <Typography variant="body2">{t("blacklistSyncReview.more", { count: journal.total - journal.results.length })}</Typography>}
      </Stack>
    </Box>
  );
}
