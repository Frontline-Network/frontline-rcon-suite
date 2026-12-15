import { Box, Button, Stack, Typography } from "@mui/material";
import { ChevronRightRounded } from "@mui/icons-material";
import { Link } from "react-router-dom";
import { phonePanel } from "@/components/shared/PhoneControls";
import { tr, vipLocale } from "./copy";

const hours = (seconds) =>
  (seconds / 3600).toLocaleString(vipLocale(), { maximumFractionDigits: 2 });

export default function PhoneRewardJournal({
  rows,
  labels,
  results,
  reasons,
  noticeResults,
  onReview,
}) {
  if (!rows.length)
    return (
      <Typography color="text.secondary" sx={{ py: 2 }}>
        {tr("Noch keine Vergaben für diese Auswahl.")}
      </Typography>
    );
  return (
    <Stack
      component="ul"
      gap={1.5}
      aria-label={tr("VIP-Vergabejournal")}
      sx={{ m: 0, p: 0, listStyle: "none" }}
    >
      {rows.map((r) => (
        <Stack
          component="li"
          key={r.id}
          gap={0.75}
          sx={{ ...phonePanel, p: 1.75, overflowWrap: "anywhere" }}
        >
          <Stack
            direction="row"
            flexWrap="wrap"
            alignItems="baseline"
            justifyContent="space-between"
            gap={0.5}
          >
            <Typography
              fontWeight={700}
              color={
                r.status === "review"
                  ? "warning.main"
                  : r.status === "awarded"
                  ? "success.main"
                  : "text.primary"
              }
            >
              {results[r.status] || r.status}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              {new Date(r.occurred * 1000).toLocaleString(vipLocale())}
            </Typography>
          </Stack>
          <Button
            component={Link}
            to={"/records/players/" + encodeURIComponent(r.player_id)}
            endIcon={<ChevronRightRounded />}
            sx={{
              minHeight: 48,
              px: 0,
              "& .MuiButton-endIcon": { mr: 0 },
              fontSize: 16,
              textAlign: "left",
              textTransform: "none",
              justifyContent: "space-between",
              borderBlock: "1px solid",
              borderColor: "divider",
            }}
          >
            <Box
              component="span"
              sx={{ minWidth: 0, overflowWrap: "anywhere" }}
            >
              {r.player_id}
            </Box>
          </Button>
          <Typography fontWeight={600}>{labels[r.rule] || r.rule}</Typography>
          <Typography>
            <strong>{hours(r.credited_seconds)} h</strong> {tr("von")}{" "}
            {hours(r.requested_seconds)} {tr("h beantragt")}
          </Typography>
          {["prepared", "review"].includes(r.status) && (
            <Typography variant="body2">
              {tr("Budget reserviert; Gutschrift unbestätigt")}
            </Typography>
          )}
          {r.reason && (
            <Typography color="text.secondary" variant="body2">
              {reasons[r.reason] || r.reason}
            </Typography>
          )}
          {r.notice && (
            <Typography variant="body2">
              {noticeResults[r.notice.status] || r.notice.status}
            </Typography>
          )}
          {r.status === "review" && (
            <>
              <Typography variant="body2">
                {tr("Zielablauf:")} {r.target || tr("unbekannt")}
              </Typography>
              {onReview && (
                <Button
                  variant="outlined"
                  sx={{ minHeight: 48 }}
                  onClick={() => onReview(r)}
                >
                  {tr("Als geprüft markieren")}
                </Button>
              )}
            </>
          )}
        </Stack>
      ))}
    </Stack>
  );
}
