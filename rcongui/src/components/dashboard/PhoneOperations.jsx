import { useState } from "react";
import { Box, Button, LinearProgress, Stack, Typography } from "@mui/material";
import {
  ArrowForwardRounded,
  NotificationsNoneRounded,
} from "@mui/icons-material";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import MobileSheet from "@/components/shared/MobileSheet";
import { PhoneRow, phonePanel } from "@/components/shared/PhoneControls";

export default function PhoneOperations({
  status,
  summary,
  count,
  tone,
  tasks,
  loading,
  balance,
  noLeaderCounts,
  verdict,
  children,
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const attention = loading
    ? t("common.loading")
    : count
    ? t("dashboard.operations.situation.attention", { count })
    : t("dashboard.operations.situation.clear");
  return (
    <Box data-testid="operations-overview">
      <PhoneRow
        icon={<NotificationsNoneRounded color={loading ? "action" : tone} />}
        title={attention}
        detail={
          t("dashboard.operations.situation.title") +
          " · " +
          t("dashboard.operations.teamStatus.title")
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        sx={{ ...phonePanel, px: 1.5 }}
      />
      <MobileSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t("dashboard.operations.situation.title")}
      >
        <Stack gap={2} sx={{ px: 1, pb: 1 }}>
          <Box>
            <Typography variant="body2" color="text.secondary">
              {status}
            </Typography>
            {loading ? (
              <LinearProgress />
            ) : (
              <Typography sx={{ mt: 1 }}>
                {summary || t("dashboard.operations.situation.clearSummary")}
              </Typography>
            )}
          </Box>
          <Box>
            <Typography component="h3" variant="h6">
              {t("dashboard.operations.tasks.title")}
            </Typography>
            {tasks.map(
              ({
                key,
                to,
                titleKey,
                actionKey,
                age,
                context,
                icon: Icon,
                tone,
                priorityKey,
              }) => (
                <PhoneRow
                  key={key}
                  component={Link}
                  to={to}
                  icon={<Icon sx={{ color: tone }} />}
                  title={t(titleKey)}
                  detail={
                    <>
                      {context}
                      <Box component="span" sx={{ display: "block", mt: 0.5 }}>
                        {t(priorityKey)} · {age} ·{" "}
                        <Box component="span" sx={{ color: "primary.main" }}>
                          {t(actionKey)}
                        </Box>
                      </Box>
                    </>
                  }
                />
              )
            )}
            {!tasks.length && !loading && (
              <Typography color="text.secondary">
                {t("dashboard.operations.tasks.empty")}
              </Typography>
            )}
            <Button
              component={Link}
              to="/records/game-logs"
              fullWidth
              endIcon={<ArrowForwardRounded />}
            >
              {t("dashboard.operations.tasks.all")}
            </Button>
          </Box>
          <Stack gap={1.5} sx={{ ...phonePanel, p: 1.5 }}>
            <Typography component="h3" variant="h6">
              {t("dashboard.operations.teamStatus.title")}
            </Typography>
            {balance && (
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2,minmax(0,1fr))",
                  gap: 1.5,
                }}
              >
                {["allies", "axis"].map((team) => (
                  <Box key={team}>
                    <Typography
                      sx={{
                        fontWeight: 700,
                        color: team === "axis" ? "error.main" : "info.main",
                      }}
                    >
                      {t("dashboard." + team)}
                    </Typography>
                    <Typography variant="body2">
                      {balance.team_counts[team]}{" "}
                      {t("dashboard.operations.teamStatus.players")}
                    </Typography>
                    <Typography variant="body2">
                      {t("dashboard.operations.teamStatus.strengthIndex")} ·{" "}
                      {Math.round(balance.team_ratings[team])}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t("dashboard.operations.teamStatus.withoutLeader", {
                        count: noLeaderCounts[team],
                      })}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
            <Box>
              <Typography sx={{ color: verdict.tone, fontWeight: 600 }}>
                {verdict.title}
              </Typography>
              <Typography variant="body2">{verdict.description}</Typography>
            </Box>
            <Button
              component={Link}
              to="/views/team"
              fullWidth
              variant="outlined"
            >
              {t("navigation.links.team")}
            </Button>
          </Stack>
          <Box>
            <Typography component="h3" variant="h6">
              {t("dashboard.operations.events.title")}
            </Typography>
            {children}
            <Button
              component={Link}
              to="/records/game-logs"
              fullWidth
              endIcon={<ArrowForwardRounded />}
            >
              {t("dashboard.operations.events.all")}
            </Button>
          </Box>
          <Button
            component={Link}
            to="/views/live"
            fullWidth
            variant="contained"
          >
            {t("dashboard.openLive")}
          </Button>
        </Stack>
      </MobileSheet>
    </Box>
  );
}
