import {
  Box,
  ButtonBase,
  Checkbox,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import PlayerInitials from "@/components/shared/PlayerInitials";
import { getPlayerKdr, getRoleLabel, getTeamLabel } from "./live-session-utils";

export default function MobileSessions({
  table,
  loading,
  onInspect,
  selecting,
}) {
  const { t } = useTranslation();
  const rows = table.getRowModel().rows;
  const sort = table.getState().sorting[0]?.id || "time";
  const maximum = Math.max(
    1,
    ...rows.map((row) => Number(row.getValue("time")) || 0)
  );
  if (loading) return <LinearProgress />;
  if (!rows.length)
    return <Typography sx={{ p: 2 }}>{t("common.noResults")}</Typography>;
  return (
    <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
      {rows.map((row) => {
        const player = row.original;
        const time = Number(row.getValue("time")) || 0;
        return (
          <Stack
            key={row.id}
            component="li"
            direction="row"
            alignItems="center"
            sx={{
              borderBottom: "1px solid",
              borderColor: "divider",
              bgcolor: row.getIsSelected() ? "action.selected" : undefined,
            }}
          >
            {selecting && (
              <Checkbox
                checked={row.getIsSelected()}
                onChange={row.getToggleSelectedHandler()}
                inputProps={{
                  "aria-label": t("common.selectPlayer", { name: player.name }),
                }}
                sx={{ width: 44, height: 44 }}
              />
            )}
            <ButtonBase
              onClick={() => onInspect(player)}
              aria-haspopup="dialog"
              sx={{
                flex: 1,
                minWidth: 0,
                gap: 1,
                textAlign: "left",
                py: 1,
                pr: 1,
                pl: selecting ? 0 : 1,
              }}
            >
              <PlayerInitials player={player} />
              <Box component="span" sx={{ minWidth: 0, flex: 1 }}>
                <Typography
                  noWrap
                  component="span"
                  display="block"
                  fontWeight={650}
                >
                  {player.name}
                </Typography>
                <Typography
                  noWrap
                  component="span"
                  display="block"
                  variant="body2"
                  color="text.secondary"
                >
                  {getTeamLabel(t, player.team)} ·{" "}
                  {getRoleLabel(t, player.role)}
                </Typography>
                {sort === "time" && (
                  <LinearProgress
                    variant="determinate"
                    value={(100 * time) / maximum}
                    color="info"
                    sx={{ mt: 0.75, height: 6, borderRadius: 6 }}
                  />
                )}
              </Box>
              <Stack component="span" alignItems="end">
                <Typography variant="caption" color="text.secondary">
                  {t(
                    sort === "time"
                      ? "mobileLive.timeLabel"
                      : sort === "kills"
                      ? "stats.liveSessions.sortKills"
                      : "stats.liveSessions.kdrShort"
                  )}
                </Typography>
                {sort === "time"
                  ? Math.floor(time / 60) +
                    ":" +
                    String(Math.floor(time % 60)).padStart(2, "0")
                  : sort === "kills"
                  ? row.getValue("kills")
                  : getPlayerKdr(player).toFixed(2)}
              </Stack>
            </ButtonBase>
          </Stack>
        );
      })}
    </Box>
  );
}
