import { Box, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { getThemeTeamColor } from "@/themes/teamColors";
import { sectorCounts } from "./battlefield.mjs";
import { sectorSpan } from "./interaction.mjs";
import { sectorColors } from "../../settings/maps/geofences/sectors.mjs";

const teams = ["allies", "axis"];
export const railWidth = 42;
export const railHeight = 32;

// These grid cells sit beside the SVG. Only the length and position of
// each sector follow the camera, so labels stay readable at every zoom.
export function mapGrid(vertical, hasSectors, showCounts, phone) {
  const labels = hasSectors ? "labels" : ".";
  const counts = hasSectors && showCounts ? "counts" : ".";
  const plot = vertical
    ? `"${labels} map ${counts}"`
    : `"${labels}" "map" "${counts}"`;
  const tools = vertical ? '"tools tools tools"' : '"tools"';
  return {
    display: "grid",
    gridTemplateAreas: phone ? `${plot} ${tools}` : `${tools} ${plot}`,
    gridTemplateColumns: vertical
      ? `${railWidth}px minmax(0,1fr) ${showCounts ? railWidth : 0}px`
      : "minmax(0,1fr)",
  };
}

export default function SectorRails({
  board,
  camera,
  view,
  players,
  unavailable,
}) {
  const theme = useTheme();
  const horizontal = board.map.orientation === "horizontal";
  const colors = Object.fromEntries(
    teams.map((team) => [team, getThemeTeamColor(theme, team)])
  );
  const counts =
    players && !unavailable && sectorCounts(players, board.sectors);
  const sectors = board.sectors.flatMap(({ rect, range, owner, access }, i) => {
    const span = sectorSpan(rect, horizontal, camera, view);
    if (!span) return [];
    const start = span.start * 100 + "%";
    const end = (1 - span.end) * 100 + "%";
    return [
      {
        range,
        owner,
        access: board.plan && board.layers.zones ? access : null,
        count: counts?.[i],
        position: horizontal
          ? { left: start, right: end }
          : { top: start, bottom: end },
      },
    ];
  });
  const rail = (totals) => (
    <Box
      data-testid={totals ? "player-rail" : "sector-rail"}
      sx={{
        position: "relative",
        gridArea: totals ? "counts" : "labels",
        height: horizontal ? railHeight : undefined,
        minHeight: 0,
        minWidth: 0,
        bgcolor: "background.paper",
        overflow: "hidden",
        userSelect: "none",
        fontSize: 12,
        fontWeight: 700,
        fontVariantNumeric: "tabular-nums",
        "& > div": {
          position: "absolute",
          inset: 0,
          overflow: "hidden",
          display: "grid",
          placeItems: "center",
          containerType: "size",
          whiteSpace: "nowrap",
        },
        "& > div + div": {
          [horizontal ? "borderLeft" : "borderTop"]: 1,
          borderColor: "divider",
        },
        // A sliver at the edge keeps its colour, never half a label or number.
        "& > div > span": {
          [horizontal
            ? `@container (max-width: ${totals ? 27 : 30}px)`
            : `@container (max-height: ${totals ? 26 : 18}px)`]: {
            display: "none",
          },
        },
      }}
    >
      {sectors.map(({ range, owner, access, count, position }) => {
        const ownership = board.ready && board.mode === "warfare";
        const color = ownership
          ? colors[owner] || theme.palette.warning.main
          : theme.palette.text.secondary;
        const permitted =
          access === "both"
            ? board.t.both
            : access && board.map[access].toUpperCase();
        const label = totals
          ? unavailable
            ? range + " · " + unavailable
            : `${board.t.plotted} ${range} · ${teams
                .map(
                  (side) => board.map[side].toUpperCase() + " " + count[side]
                )
                .join(" · ")}`
          : permitted
          ? range + " · " + board.t.access + " " + permitted
          : !ownership
          ? range
          : range +
            " · " +
            (owner ? board.map[owner].toUpperCase() : board.t.neutral);
        return (
          <Box
            key={range}
            data-range={range}
            data-access={totals ? undefined : access}
            data-testid={totals ? "sector-players" : "sector-range"}
            style={position}
            title={label}
            role="img"
            aria-label={label}
            sx={
              !totals && access
                ? {
                    bgcolor: alpha(
                      sectorColors[access],
                      theme.palette.mode === "dark" ? 0.26 : 0.13
                    ),
                    boxShadow: `inset ${horizontal ? "0 -3px" : "-3px 0"} 0 ${
                      sectorColors[access]
                    }`,
                  }
                : !totals
                ? {
                    bgcolor: alpha(color, 0.1),
                    boxShadow: `inset ${
                      horizontal ? "0 -3px" : "-3px 0"
                    } 0 ${color}`,
                  }
                : undefined
            }
          >
            {totals ? (
              <Box
                component="span"
                sx={{
                  display: "flex",
                  flexDirection: horizontal ? "row" : "column",
                  gap: horizontal ? "clamp(4px, 12cqw, 20px)" : 0.5,
                  [horizontal
                    ? "@container (max-width: 65px)"
                    : "@container (max-height: 42px)"]: {
                    flexDirection: "column",
                    fontSize: 11,
                    lineHeight: "12px",
                    gap: 0,
                  },
                }}
              >
                {teams.map((side) => (
                  <Box
                    component="span"
                    key={side}
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.5,
                    }}
                  >
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        width: 7,
                        height: 7,
                        bgcolor: colors[side],
                        borderRadius: side === "allies" ? "50%" : 0,
                        transform:
                          side === "axis" ? "rotate(45deg)" : undefined,
                      }}
                    />
                    <span data-side={side}>{count?.[side] ?? "–"}</span>
                  </Box>
                ))}
              </Box>
            ) : (
              <Box
                component="span"
                sx={{
                  display: "flex",
                  gap: horizontal ? 1 : 0.25,
                  alignItems: "center",
                  flexDirection: horizontal ? "row" : "column",
                  lineHeight: 1.25,
                  "& > span": {
                    fontWeight: 600,
                    fontSize: 11,
                    [horizontal
                      ? "@container (max-width: 76px)"
                      : "@container (max-height: 36px)"]: { display: "none" },
                  },
                }}
              >
                {range}
                {permitted && <span>{permitted}</span>}
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
  return (
    <>
      {rail(false)}
      {players && rail(true)}
    </>
  );
}
