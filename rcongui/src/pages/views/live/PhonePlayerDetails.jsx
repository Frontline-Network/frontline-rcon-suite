import { Box, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import PlayerIdentifiers from "@/components/player/profile/Identifiers";
import { phonePanel } from "@/components/shared/PhoneControls";
import { formatRoleLabel, formatSquadLabel } from "./player-display-labels";

function Facts({ items, columns }) {
  return (
    <Box
      component="dl"
      sx={{
        ...phonePanel,
        m: 0,
        display: "grid",
        p: 1.5,
        gap: 1.5,
        gridTemplateColumns: "repeat(" + columns + ", minmax(0,1fr))",
      }}
    >
      {items.map(([label, value, color]) => (
        <Box key={label} sx={{ minWidth: 0 }}>
          <Box
            component="dt"
            sx={{ fontSize: 13, color: "text.secondary", lineHeight: 1.3 }}
          >
            {label}
          </Box>
          <Box
            component="dd"
            sx={{
              m: 0,
              mt: 0.4,
              fontWeight: 650,
              fontSize: 16,
              color,
              lineHeight: 1.3,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {value}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export default function PhonePlayerDetails({
  player,
  detail,
  decimalFormatter,
  riskColor,
  children,
}) {
  const { t } = useTranslation();
  const label = (key) => t("views.table." + key);
  const yesNo = (v) => t(v ? "common.yes" : "common.no");

  return (
    <Stack
      component="section"
      data-testid="live-player-detail-panel"
      aria-label={t("views.table.playerSummary") + " · " + detail.name}
      sx={{
        minWidth: 0,
        width: "100%",
        gap: 1.5,
        overflowWrap: "anywhere",
        "& [data-identity-kind] > div:first-child > div:last-child": {
          fontSize: 14,
        },
        "& [data-identity-kind] .MuiTypography-root": { fontSize: 13 },
        "& .player-id-copy": { borderRadius: "10px", bgcolor: "action.hover" },
        "& .player-detail-actions > *": { minWidth: 0, maxWidth: "100%" },
        "& .player-detail-actions .MuiButton-root": {
          minHeight: 48,
          width: "100%",
          whiteSpace: "normal",
          textAlign: "left",
          justifyContent: "flex-start",
          px: 1,
          gap: 1,
          fontSize: 16,
          borderBottom: 1,
          borderColor: "divider",
          "& .MuiButton-endIcon": { ml: "auto" },
        },
      }}
    >
      <Box sx={{ ...phonePanel, p: 1.5 }}>
        <Box sx={{ fontWeight: 650, mb: 1 }}>{detail.platform}</Box>
        <PlayerIdentifiers player={player} variant="compact" />
      </Box>
      <Facts
        columns={2}
        items={[
          [
            label("faction"),
            t("views.team." + detail.team, { defaultValue: detail.team }),
          ],
          [label("clanTag"), detail.clan || "–"],
          [label("unit"), formatSquadLabel(detail.unit)],
          [label("role"), formatRoleLabel(t, detail.role)],
        ]}
      />
      <Facts
        columns={3}
        items={[
          [label("vip"), yesNo(detail.isVip)],
          [t("views.live.watched"), yesNo(detail.isWatched)],
          [
            label("warnings"),
            detail.warningsCount,
            detail.warningsCount ? "warning.main" : undefined,
          ],
          [label("kills"), detail.kills],
          [label("deaths"), detail.deaths],
          [label("teamKillsShort"), detail.teamkillRisk.count, riskColor],
          ["K/D", decimalFormatter.format(detail.kd)],
          ["KPM", decimalFormatter.format(detail.kpm)],
          [label("timeShort"), detail.playtime],
        ]}
      />
      <Facts
        columns={2}
        items={["combat", "offense", "defense", "support"].map((k) => [
          label(k + "Short"),
          detail.scores[k],
        ])}
      />
      {children}
    </Stack>
  );
}
