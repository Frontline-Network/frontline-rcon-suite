import PhoneTableSort from "@/components/table/PhoneTableSort";
import Table from "@/components/table/Table";
import {
  Box,
  Button,
  Collapse,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { memo, useCallback, useMemo, useState } from "react";
import { DebouncedSearchInput } from "@/components/shared/DebouncedSearchInput";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import { TeamSelectionToolbar } from "./TeamSelectionToolbar";
import {
  ActionButton,
  ActionMenuButton,
} from "@/features/player-action/ActionMenu";
import {
  generatePlayerActions,
  kickAction,
  messageAction,
  punishAction,
} from "@/features/player-action/actions";
import { TableToolbar } from "@/components/table/TableToolbar";
import { useTranslation } from "react-i18next";
import { getTeamkillRisk } from "@/utils/teamkill-risk.mjs";
import PlayerDetailPanel from "./player-detail-panel";
import PlayerTableLayout from "./player-table-layout";
import { usePlayerSidebar } from "@/hooks/usePlayerSidebar";
import { mobileSearch } from "@/components/shared/AuroraMapHeader";
import MobilePlayerList from "./mobile-player-list";

const getPlayerRowProps = (row) => ({
  "data-player-row": "true",
  "data-expanded": String(row.getIsExpanded()),
  sx: (theme) => ({
    bgcolor: "background.paper",
    borderBottom: `1px solid ${
      theme.vars
        ? `rgba(${theme.vars.palette.text.primaryChannel} / 0.12)`
        : theme.palette.divider
    }`,
    "& > td": {
      bgcolor: "background.paper",
    },
    "&:hover > td": {
      bgcolor: "action.hover",
    },
    ...(row.getIsSelected() && {
      borderBottomColor: "primary.dark",
      "& > td": {
        bgcolor: "action.selected",
      },
    }),
    ...(row.getIsExpanded() && {
      borderBottomColor: "primary.main",
      "& > td": {
        bgcolor: "action.selected",
      },
      "& > td:first-of-type": {
        bgcolor: "action.selected",
        boxShadow: `inset 3px 0 0 ${theme.palette.primary.main}`,
      },
      "& [aria-expanded='true']": {
        color: "primary.main",
      },
    }),
  }),
});

const PlayersTable = ({
  table,
  teamData,
  selectedPlayers,
  isFetching,
  tableConfig,
  onConfigure,
  settingsBusy,
  mobileLive,
  toolsOpen,
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
  // The mobile command deck is capability-based rather than phone-only. A
  // narrow tablet does not have enough room for the desktop operations table
  // either, so it receives the same touch-native roster and action sheet.
  const isCompactOperations = useMediaQuery(theme.breakpoints.down("md"));
  const { openWithId } = usePlayerSidebar();
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const activeColumnFilters = table.getState().columnFilters;
  const teamFilter = table.getColumn("team")?.getFilterValue();
  const teamkillFilter = table.getColumn("team_kills")?.getFilterValue();
  const quickFilter = ["axis", "allies", "unassigned"].includes(teamFilter)
    ? teamFilter
    : teamkillFilter === "risk"
    ? "risk"
    : activeColumnFilters.length === 0
    ? "all"
    : null;

  const counts = useMemo(() => {
    const rows = table.options.data ?? [];
    return rows.reduce(
      (acc, player) => {
        acc.all += 1;
        if (player.team === "axis") acc.axis += 1;
        if (player.team === "allies") acc.allies += 1;
        if (player.team === "unassigned") acc.lobby += 1;
        if (getTeamkillRisk(player).count > 0) acc.risk += 1;
        return acc;
      },
      { all: 0, axis: 0, allies: 0, lobby: 0, risk: 0 }
    );
  }, [table.options.data]);

  const handleQuickFilter = (_event, value) => {
    const nextValue = value ?? "all";

    if (nextValue === "all") {
      table.resetColumnFilters();
      return;
    }

    table.getColumn("team")?.setFilterValue(undefined);
    table.getColumn("team_kills")?.setFilterValue(undefined);
    // Turning off a phone shortcut keeps the current player search intact.
    if (mobileLive && nextValue === quickFilter) return;
    if (["axis", "allies", "unassigned"].includes(nextValue)) {
      table.getColumn("team")?.setFilterValue(nextValue);
    }
    if (nextValue === "risk") {
      table.getColumn("team_kills")?.setFilterValue("risk");
    }
  };

  const renderPlayerDetails = useCallback(
    ({ row }) => (
      <Box
        id={`live-player-details-${row.id}`}
        role="region"
        aria-label={t("views.live.playerDetails", {
          name: row.original.name,
        })}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.stopPropagation();
          table.setExpanded({});
          window.requestAnimationFrame(() => {
            document
              .querySelector(`[aria-controls="live-player-details-${row.id}"]`)
              ?.focus();
          });
        }}
      >
        <PlayerDetailPanel
          player={row.original}
          onOpenProfile={(player) => openWithId(player.player_id)}
        />
      </Box>
    ),
    [openWithId, t, table]
  );

  return (
    <Box
      data-theme-surface={mobileLive ? undefined : "panel"}
      component="section"
      data-testid="live-players-panel"
      data-roster={mobileLive || undefined}
      sx={(theme) =>
        mobileLive
          ? {
              "&&": {
                minWidth: 0,
                bgcolor: "transparent",
                overflow: "visible",
              },
            }
          : {
              border: `1px solid ${theme.palette.divider}`,
              bgcolor: "background.paper",
              minWidth: 0,
            }
      }
    >
      {(!mobileLive || toolsOpen) && (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
          sx={{
            px: mobileLive ? 0.5 : 1.25,
            py: { xs: 0.75, md: 1 },
            ...(mobileLive && { mb: 1.5 }),
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Stack direction="row" alignItems="center" spacing={0.75}>
            {!mobileLive && (
              <Typography variant="h6">{t("views.live.players")}</Typography>
            )}
            <Typography
              variant="caption"
              sx={{ color: "text.secondary", whiteSpace: "nowrap" }}
            >
              {!mobileLive && "· "}
              {counts.all} {t("views.live.online")}
            </Typography>
            <Box
              sx={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                bgcolor: "success.main",
              }}
            />
          </Stack>
          <Button
            size="small"
            startIcon={<TuneOutlinedIcon />}
            onClick={onConfigure}
            disabled={settingsBusy}
            sx={{ minHeight: 44 }}
          >
            {t("views.live.configurePlayerTable")}
          </Button>
        </Stack>
      )}

      {mobileLive ? (
        <Stack gap={1.75} sx={{ mb: 1.5 }}>
          {toolsOpen && <PhoneTableSort table={table} />}
          <DebouncedSearchInput
            placeholder={t("mobileLive.search")}
            initialValue={
              table.getColumn("player_summary")?.getFilterValue() ?? ""
            }
            onChange={(value) =>
              table.getColumn("player_summary")?.setFilterValue(value)
            }
            debounce={150}
            sx={mobileSearch}
          />
          <Box
            role="group"
            aria-label={t("views.live.quickFilters")}
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(3,1fr)",
              padding: "3px",
              gap: "3px",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: "10px",
              bgcolor: "background.paper",
            }}
          >
            {["all", "allies", "axis"].map((team) => {
              const selected = team === (teamFilter || "all");
              return (
                <Button
                  key={team}
                  color="inherit"
                  aria-pressed={selected}
                  onClick={() =>
                    table
                      .getColumn("team")
                      ?.setFilterValue(team === "all" ? undefined : team)
                  }
                  sx={(theme) => ({
                    fontSize: "clamp(13px,4vw,16px)",
                    "&&&": { fontWeight: 400, borderRadius: "9px !important" },
                    p: 0.25,
                    minWidth: 0,
                    boxShadow: selected
                      ? `inset 0 0 0 1.5px ${theme.palette.primary.main}`
                      : "none",
                    bgcolor: selected ? "action.selected" : "transparent",
                    backgroundImage: selected
                      ? `linear-gradient(${theme.palette.primary.main}85, ${theme.palette.primary.main}54)`
                      : "none",
                  })}
                >
                  {t(team === "all" ? "common.all" : `mobileLive.${team}`)}{" "}
                  {counts[team]}
                </Button>
              );
            })}
          </Box>
          {activeColumnFilters.some(
            ({ id, value }) =>
              id !== "player_summary" &&
              (id !== "team" || !["allies", "axis"].includes(value))
          ) && (
            <Button onClick={() => table.resetColumnFilters()}>
              {t("common.clearSelection")} · {t("views.live.quickFilters")}
            </Button>
          )}
        </Stack>
      ) : (
        <Stack
          direction={{ xs: "column", md: "row" }}
          alignItems={{ xs: "stretch", md: "center" }}
          gap={1}
          sx={{
            p: { xs: 0.75, md: 1 },
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Box
            sx={{
              minWidth: { xs: "100%", md: 220 },
              flex: { md: "1 1 280px" },
            }}
          >
            <DebouncedSearchInput
              placeholder={t("views.team.searchPlayer")}
              initialValue={
                table.getColumn("player_summary")?.getFilterValue() ?? ""
              }
              onChange={(value) =>
                table.getColumn("player_summary")?.setFilterValue(value)
              }
            />
          </Box>
          <FormControl
            size="small"
            sx={{ display: { xs: "flex", md: "none" }, width: "100%" }}
          >
            <InputLabel id="live-mobile-quick-filter-label">
              {t("views.live.quickFilters")}
            </InputLabel>
            <Select
              labelId="live-mobile-quick-filter-label"
              value={quickFilter ?? "custom"}
              label={t("views.live.quickFilters")}
              onChange={(event) => handleQuickFilter(null, event.target.value)}
            >
              {quickFilter === null ? (
                <MenuItem value="custom" disabled>
                  {t("views.live.customPreset")}
                </MenuItem>
              ) : null}
              <MenuItem value="all">
                {t("common.all")} · {counts.all}
              </MenuItem>
              <MenuItem value="axis">
                {t("views.team.axis")} · {counts.axis}
              </MenuItem>
              <MenuItem value="allies">
                {t("views.team.allies")} · {counts.allies}
              </MenuItem>
              <MenuItem value="unassigned">
                {t("views.live.lobby")} · {counts.lobby}
              </MenuItem>
              <MenuItem value="risk">
                {t("views.live.suspicious")} · {counts.risk}
              </MenuItem>
            </Select>
          </FormControl>
          <Box
            sx={{
              display: { xs: "none", md: "block" },
              maxWidth: "100%",
            }}
          >
            <ToggleButtonGroup
              value={quickFilter}
              exclusive
              onChange={handleQuickFilter}
              size="small"
              aria-label={t("views.live.quickFilters")}
              sx={{
                display: "inline-flex",
                flexWrap: "wrap",
                gap: "1px",
                minWidth: 0,
                "& .MuiToggleButtonGroup-grouped": {
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 0,
                  flex: "0 0 auto",
                  m: 0,
                  minHeight: 44,
                  whiteSpace: "nowrap",
                },
              }}
            >
              <ToggleButton value="all">
                {t("common.all")} {counts.all}
              </ToggleButton>
              <ToggleButton value="axis">
                {t("views.team.axis")} {counts.axis}
              </ToggleButton>
              <ToggleButton value="allies">
                {t("views.team.allies")} {counts.allies}
              </ToggleButton>
              <ToggleButton value="unassigned">
                {t("views.live.lobby")} {counts.lobby}
              </ToggleButton>
              <ToggleButton value="risk">
                {t("views.live.suspicious")} {counts.risk}
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        </Stack>
      )}

      {(!mobileLive || toolsOpen || advancedFiltersOpen) && (
        <TableToolbar
          sx={{
            ...(mobileLive && {
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: 0.75,
              mb: 1,
              "& > button": { minHeight: 44, px: 0.5 },
              "& > button:first-of-type": { gridColumn: "1 / -1" },
            }),
            borderLeft: 0,
            borderRight: 0,
            minHeight: { xs: 44, md: 48 },
            px: 0.5,
            py: { xs: 0, md: 0.5 },
          }}
        >
          <Button
            size="small"
            startIcon={<TuneOutlinedIcon />}
            variant={mobileLive ? "outlined" : "text"}
            onClick={() => setAdvancedFiltersOpen((open) => !open)}
            aria-expanded={advancedFiltersOpen}
          >
            {t(
              mobileLive ? "mobileLive.select" : "views.live.selectionFilters"
            )}
          </Button>
          {!mobileLive && <Box sx={{ flexGrow: 1 }} />}
          {mobileLive && (
            <Button
              aria-pressed={quickFilter === "risk"}
              variant={quickFilter === "risk" ? "contained" : "outlined"}
              onClick={() => handleQuickFilter(null, "risk")}
            >
              {t("views.live.suspicious")} {counts.risk}
            </Button>
          )}
          {mobileLive && (
            <Button
              aria-pressed={quickFilter === "unassigned"}
              variant={quickFilter === "unassigned" ? "contained" : "outlined"}
              onClick={() => handleQuickFilter(null, "unassigned")}
            >
              {t("views.live.lobby")} {counts.lobby}
            </Button>
          )}
        </TableToolbar>
      )}

      <Collapse in={advancedFiltersOpen}>
        <Box sx={{ borderBottom: "1px solid", borderColor: "divider" }}>
          {teamData ? (
            <TeamSelectionToolbar table={table} teamData={teamData} />
          ) : null}
        </Box>
      </Collapse>

      {isCompactOperations ? (
        <MobilePlayerList
          table={table}
          aurora={mobileLive}
          selecting={advancedFiltersOpen || selectedPlayers.length > 0}
          isFetching={isFetching && (!mobileLive || !teamData)}
          onOpenProfile={(player) => openWithId(player.player_id)}
        />
      ) : (
        <PlayerTableLayout
          data-testid="live-player-table-layout"
          tableConfig={tableConfig}
        >
          <Table
            table={table}
            config={tableConfig}
            isFetching={isFetching}
            showTopScrollbar
            topScrollbarLabel={t("views.live.horizontalTableScroll")}
            rowProps={getPlayerRowProps}
            renderSubComponent={renderPlayerDetails}
          />
        </PlayerTableLayout>
      )}

      {selectedPlayers.length > 0 ? (
        <Stack
          data-testid="live-batch-actions"
          direction={{ xs: "column", sm: "row" }}
          alignItems={{ xs: "stretch", sm: "center" }}
          gap={1}
          sx={(theme) => ({
            position: "sticky",
            bottom: "var(--mobile-action-offset, 0px)",
            maxHeight: isCompactOperations ? "48dvh" : undefined,
            overflowY: "auto",
            zIndex: 6,
            borderTop: `1px solid ${theme.palette.primary.dark}`,
            bgcolor: "background.paper",
            boxShadow: theme.shadows[1],
            px: 1.25,
            py: 1,
          })}
        >
          <Typography variant="subtitle2">
            {t("views.live.playersSelected", { count: selectedPlayers.length })}
          </Typography>
          <Button
            size="small"
            color="inherit"
            onClick={() => table.resetRowSelection()}
          >
            {t("views.live.clearSelection")}
          </Button>
          <Box sx={{ flexGrow: 1 }} />
          <ActionButton action={messageAction} recipients={selectedPlayers} />
          <ActionButton action={punishAction} recipients={selectedPlayers} />
          <ActionButton action={kickAction} recipients={selectedPlayers} />
          <ActionMenuButton
            actions={generatePlayerActions({
              multiAction: true,
              onlineAction: true,
            })}
            recipients={selectedPlayers}
            orientation="horizontal"
            disableRipple
            renderButton={(buttonProps) => (
              <Button
                {...buttonProps}
                size="small"
                variant="contained"
                endIcon={<MoreHorizIcon />}
              >
                {t("views.live.moreActions")}
              </Button>
            )}
          />
        </Stack>
      ) : null}
    </Box>
  );
};

export default memo(PlayersTable);
