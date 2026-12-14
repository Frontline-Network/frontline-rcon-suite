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

export default function MobileSessions({ table, loading, onInspect }) {
  const { t } = useTranslation();
  const rows = table.getRowModel().rows;
  if (loading) return <LinearProgress />;
  if (!rows.length)
    return <Typography sx={{ p: 2 }}>{t("common.noResults")}</Typography>;
  return (
    <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
      {rows.map((row) => {
        const player = row.original;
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
            <Checkbox
              checked={row.getIsSelected()}
              onChange={row.getToggleSelectedHandler()}
              inputProps={{
                "aria-label": t("common.selectPlayer", { name: player.name }),
              }}
              sx={{ width: 44, height: 44 }}
            />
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
              </Box>
              <Stack component="span" alignItems="end">
                <Typography variant="caption" color="text.secondary">
                  {t("stats.liveSessions.kdrShort")}
                </Typography>
                {getPlayerKdr(player).toFixed(2)}
              </Stack>
            </ButtonBase>
          </Stack>
        );
      })}
    </Box>
  );
}
