import { MobileDateTimePicker } from "@mui/x-date-pickers/MobileDateTimePicker";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import RecordFilterSheet from "@/pages/records/RecordFilterSheet";
import { Tune } from "@mui/icons-material";
import { createFilterOptions } from '@mui/material/Autocomplete';
import { removePlayerIds } from "@/pages/records/game-logs/event-utils";
import { logEventLabel } from '@/utils/log-event-label';
import { selectDemoPlayerLogs } from '@/mirage/profile-parity-fixture';
import { useState, useEffect, useMemo } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Divider,
  Stack,
  TextField,
  Grid2 as Grid,
} from "@mui/material";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import FormControl from "@mui/material/FormControl";
import Select from "@mui/material/Select";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import { DesktopDateTimePicker } from "@mui/x-date-pickers/DesktopDateTimePicker";
import LocalizationProvider from "@/components/shared/LocalizedDateProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { useOutletContext, useSearchParams, useLoaderData, useSubmit, Form } from "react-router-dom";
import dayjs from "dayjs";
import { TableToolbar } from "@/components/table/TableToolbar";
import { TablePagination } from "@/components/table/TablePagination";
import { DebouncedSearchInput } from "@/components/shared/DebouncedSearchInput";
import LiveLogsTable from "@/components/live-logs/LiveLogsTable";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { getLogsColumns } from "@/pages/records/game-logs/columns";
import { logActions } from "@/utils/lib";
import downloadLogs from "@/pages/records/game-logs/download";
import DownloadIcon from "@mui/icons-material/Download";
import { DetailCard } from "../styled";
import { cmd } from "@/utils/fetchUtils";
import { useGlobalStore } from "@/stores/global-state";
import { useTranslation } from "react-i18next";
import { demoHistoricalLogs, isFakeMode } from "@/mirage/demo-data";
import {
  GameLogPlayerActionMenu,
  useGameLogPlayerActionMenu,
} from "@/pages/records/game-logs/shared-player-action-menu";

const actionOptions = Object.keys(logActions).map((option) => ({
  label: logActions[option],
  name: option,
}));

export const loader = async ({ request, params }) => {
  const url = new URL(request.url);
  const fields = {
    player_id: params.playerId,
    action: url.searchParams.get("action") ?? "",
    from: url.searchParams.get("from") ? dayjs(url.searchParams.get("from")) : null,
    till: url.searchParams.get("till") ? dayjs(url.searchParams.get("till")) : null,
    limit: url.searchParams.get("limit") ? Number(url.searchParams.get("limit")) : 250,
    time_sort: url.searchParams.get("time_sort") ?? "desc",
    exact_action: url.searchParams.get("exact_action") === "true",
    server_filter: url.searchParams.get("server_filter") ?? "",
  };

  const response = isFakeMode()
    ? { result: selectDemoPlayerLogs(demoHistoricalLogs, params.playerId, fields) }
    : await cmd.GET_HISTORICAL_LOGS({ payload: fields });
  return { logs: response.result };
};

function PhoneLogContent({ log, children }) {
  const { t } = useTranslation();
  const cleaned = removePlayerIds(log.content);
  const names = [log.player1_name, log.player2_name].filter(Boolean).join(" -> ");
  const summary = log.weapon && log.player2_name
    ? log.weapon
    : names && cleaned.startsWith(names)
    ? cleaned.slice(names.length).replace(/^\s*[:·-]?\s*/, "")
    : cleaned;
  if (summary === log.content) return <Box sx={{ fontSize: 15 }}>{children}</Box>;
  return (
    <Box component="details" sx={{ fontSize: 15 }}>
      <Box component="summary" sx={{
        minHeight: 44, py: 1.25, cursor: "pointer", color: "text.secondary",
        "&::marker": { color: "primary.main" },
      }}>
        {summary || t("mobileLive.logOriginal")}
      </Box>
      <Box sx={{ p: 1.25, bgcolor: "action.hover", borderRadius: "10px", userSelect: "text" }}>
        {children}
      </Box>
    </Box>
  );
}

function PhoneLogList({ table }) {
  const { t } = useTranslation();
  const time = table.getColumn("event_time");
  const rows = table.getRowModel().rows;
  return (
    <Box>
      <Button
        onClick={time.getToggleSortingHandler()}
        sx={{ minHeight: 44, float: "right" }}
      >
        {t("views.table.time")}{" "}
        {time.getIsSorted() === "asc" ? "↑" : time.getIsSorted() ? "↓" : "↕"}
      </Button>
      {!rows.length && <Box sx={{ p: 2 }}>{t("common.noResults")}</Box>}
      {rows.map((row, index) => {
        const dateFor = (r) => dayjs.utc(r.original.event_time).local();
        const date = dateFor(row);
        const first = !index || !date.isSame(dateFor(rows[index - 1]), "day");
        const cells = Object.fromEntries(
          row.getVisibleCells().map((cell) => [cell.column.id, cell])
        );
        const render = (key) => {
          const cell = cells[key];
          return cell && flexRender(cell.column.columnDef.cell, cell.getContext());
        };
        return (
          <Box key={row.id}>
            {first && (
              <Box
                component="h3"
                sx={{
                  fontSize: 14,
                  display: "flex",
                  alignItems: "center",
                  minHeight: 44,
                  m: 0,
                  color: "text.secondary",
                }}
              >
                {date.format("DD.MM.YYYY")}
              </Box>
            )}{" "}
            <Box
              component="article"
              key={row.id}
              sx={{
                py: 1.5,
                borderTop: "1px solid",
                borderColor: "divider",
                overflowWrap: "anywhere",
              }}
            >
              <Stack
                direction="row"
                useFlexGap
                flexWrap="wrap"
                alignItems="center"
                justifyContent="space-between"
                gap={1}
              >
                {render("type")}
                <Box color="text.secondary" sx={{ fontSize: 13 }}>
                  {date.format("HH:mm:ss")}
                </Box>
              </Stack>
              <Stack
                direction="row"
                useFlexGap
                gap={1}
                alignItems="center"
                flexWrap="wrap"
                sx={{
                  "& button": {
                    minHeight: 44,
                    whiteSpace: "normal",
                    fontSize: 16,
                    maxWidth: "100%",
                  },
                }}
              >
                {render("player1_name")}
                {row.original.player2_name && <span aria-hidden>→</span>}
                {render("player2_name")}
              </Stack>
              {row.original.content && (
                <PhoneLogContent log={row.original}>{render("content")}</PhoneLogContent>
              )}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

export default function PlayerLogs() {
  const phone = useAuroraPhone();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const TimePicker = phone ? MobileDateTimePicker : DesktopDateTimePicker;
  const { t } = useTranslation();
  const { logs: initialLogs } = useLoaderData();
  const { profile } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const submit = useSubmit();
  const server = useGlobalStore((state) => state.serverState);
  const otherServers = useGlobalStore((state) => state.servers);
  const [logs, setLogs] = useState(initialLogs);
  const playerActionMenu = useGameLogPlayerActionMenu();
  const logsColumns = useMemo(() => getLogsColumns(t), [t]);

  useEffect(() => {
    setLogs(initialLogs);
  }, [initialLogs]);

  const [formFields, setFormFields] = useState({
    action: searchParams.get("action") || "",
    limit: searchParams.get("limit") || 250,
    time_sort: searchParams.get("time_sort") || "desc",
    exact_action: searchParams.get("exact_action") === "true",
    server_filter: searchParams.get("server_filter") || "",
    from: searchParams.get("from") ? dayjs(searchParams.get("from")) : null,
    till: searchParams.get("till") ? dayjs(searchParams.get("till")) : null,
  });

  const table = useReactTable({
    data: logs ?? [],
    columns: logsColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    meta: playerActionMenu.tableMeta,
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize: 100,
      },
    },
  });

  const handleInputChange = (e) => {
    const { name, value, checked, type } = e.target;
    let newValue = value;

    if (type === "checkbox") {
      newValue = checked;
    }

    setFormFields((prev) => ({
      ...prev,
      [name]: newValue,
    }));
  };

  const handleDateChange = (name, value) => {
    setFormFields((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleActionChange = (event, newValue) => {
    setFormFields((prev) => ({
      ...prev,
      action: typeof newValue === "string" ? newValue : newValue?.name || "",
    }));
  };

  const handleClear = () => {
    setFormFields({
      action: "",
      limit: 250,
      time_sort: "desc",
      exact_action: false,
      server_filter: "",
      from: null,
      till: null,
    });
  };

  const handleDownload = () => {
    downloadLogs(logs);
  };

  const serverOptions = useMemo(() => {
    if (!server || !otherServers) return [];

    const options = [server, ...otherServers].map((server) => ({
      label: server.name,
      value: server.server_number,
    }));

    return options;
  }, [server, otherServers]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const formData = new FormData();
    
    Object.entries(formFields).forEach(([key, value]) => {
      if (value !== "" && value !== null) {
        if (key === 'from' || key === 'till') {
          formData.append(key, value.toISOString());
        } else {
          formData.append(key, value);
        }
      }
    });

    if (formData.get("server_filter") === "0") {
      formData.set("server_filter", "");
    }

    setFiltersOpen(false);
    submit(formData, {
      method: "GET",
      replace: true,
    });
  };

  const filters = (
    <Form id="player-logs-filter-form" onSubmit={handleSubmit}>
          <Grid container spacing={2} sx={{ p: phone ? 0 : 2 }}>
            {/* Action and Exact Switch */}
            <Grid size={{ xs: 12, sm: 6 }}>
              <Stack direction={{ xs: "column", md: "row" }} alignItems={{ xs: "stretch", md: "center" }} spacing={1}>
                <Autocomplete
                  openText={t("common.openOptions")}
                  closeText={t("common.closeOptions")}
                  clearText={t("common.clearSelection")}
                  noOptionsText={t("common.noResults")}
                  aria-labelledby="action_label"
                  fullWidth
                  freeSolo
                  options={actionOptions}
                  getOptionLabel={(option) => typeof option === 'string' ? option : logEventLabel(option.name, t)}
                  filterOptions={createFilterOptions({ stringify: option => `${option.name} ${logEventLabel(option.name, t)}` })}
                  renderOption={(props, option) => {
                    const { key, ...optionProps } = props;
                    return (
                      <Box key={option.name} component="li" {...optionProps}>
                        {logActions[option.name]} {logEventLabel(option.name, t)}
                      </Box>
                    );
                  }}
                  value={
                    actionOptions.find((o) => o.name === formFields.action) || formFields.action || null
                  }
                  onChange={handleActionChange}
                  onInputChange={(_event, value, reason) => {
                    // Keep a typed protocol prefix distinct from the previous
                    // selected option; translated label resets are presentation only.
                    if (reason === 'input') setFormFields(previous => ({ ...previous, action: value }));
                  }}
                  renderInput={(params) => (
                    <TextField name="action" {...params} label={t("records.gameLogs.action")} />
                  )}
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={formFields.exact_action}
                      name="exact_action"
                      onChange={handleInputChange}
                      color="primary"
                    />
                  }
                  label={t("records.gameLogs.exact")}
                  labelPlacement="end"
                />
              </Stack>
            </Grid>

            {/* Server Filter */}
            <Grid size={{ xs: 12, sm: 6 }}>
              <FormControl fullWidth>
                <InputLabel id="server_filter_label">{t("records.gameLogs.server")}</InputLabel>
                <Select
                  labelId="server_filter_label"
                  name="server_filter"
                  value={formFields.server_filter}
                  onChange={handleInputChange}
                  label={t("records.gameLogs.server")}
                >
                  <MenuItem value={0}>{t("records.gameLogs.allServers")}</MenuItem>
                  {serverOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* Limit */}
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label={t("records.gameLogs.limit")}
                name="limit"
                type="number"
                value={formFields.limit}
                onChange={handleInputChange}
              />
            </Grid>

            {/* Time Sort */}
            <Grid size={{ xs: 12, sm: 6 }}>
              <FormControl fullWidth>
                <InputLabel id="time_sort_label">{t("records.gameLogs.sort")}</InputLabel>
                <Select
                  labelId="time_sort_label"
                  name="time_sort"
                  value={formFields.time_sort}
                  onChange={handleInputChange}
                >
                  <MenuItem value={"desc"}>{t("records.gameLogs.newest")}</MenuItem>
                  <MenuItem value={"asc"}>{t("records.gameLogs.oldest")}</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            {/* Date Time Pickers */}
            <Grid size={{ xs: 12, sm: 6 }}>
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <TimePicker
                  localeText={{ openDatePickerDialogue: () => t("common.chooseDate") }}
                  value={formFields.from}
                  label={t("records.gameLogs.from")}
                  name="from"
                  onChange={(value) => handleDateChange('from', value)}
                  format="YYYY/MM/DD HH:mm"
                  slotProps={{ textField: { fullWidth: true } }}
                />
              </LocalizationProvider>
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <LocalizationProvider dateAdapter={AdapterDayjs}>
                <TimePicker
                  localeText={{ openDatePickerDialogue: () => t("common.chooseDate") }}
                  label={t("records.gameLogs.until")}
                  name="till"
                  onChange={(value) => handleDateChange('till', value)}
                  format="YYYY/MM/DD HH:mm"
                  value={formFields.till}
                  slotProps={{ textField: { fullWidth: true } }}
                />
              </LocalizationProvider>
            </Grid>

            {!phone && <>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Button
                fullWidth
                onClick={handleClear}
                variant="outlined"
                color="error"
                size="large"
              >
                {t("records.gameLogs.clear")}
              </Button>
            </Grid>

            <Grid size={{ xs: 12, sm: 6 }}>
              <Button
                fullWidth
                variant="contained"
                color="primary"
                size="large"
                type="submit"
              >
                {t("common.search")}
              </Button>
            </Grid>
            </>}
          </Grid>
        </Form>
  );
  return (
    <Stack spacing={1}>
      <Stack spacing={1} sx={{ mt: 2 }}>
        {phone ? (
          <>
            <Stack direction="row" gap={1} alignItems="center">
              <Box sx={{ minWidth: 0, flex: 1 }}>
                {" "}
                <DebouncedSearchInput
                  placeholder={t("records.gameLogs.searchLogs")}
                  onChange={(value) => {
                    table.getColumn("content")?.setFilterValue(value);
                  }}
                  sx={{ maxWidth: (theme) => theme.breakpoints.values.sm }}
                />
              </Box>
              <Button
                variant="outlined"
                sx={{ minWidth: 46, minHeight: 46 }}
                aria-label={t("mobileLive.filters")}
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen(true)}
              >
                <Tune />
              </Button>
              <Button
                sx={{ minWidth: 44, minHeight: 44 }}
                aria-label={t("records.gameLogs.download")}
                onClick={handleDownload}
              >
                <DownloadIcon />
              </Button>
            </Stack>
            <RecordFilterSheet
              title={t("mobileLive.filters")}
              open={filtersOpen}
              onClose={() => setFiltersOpen(false)}
              clearLabel={t("records.gameLogs.clear")}
              onClear={handleClear}
              applyLabel={t("common.search")}
              formId="player-logs-filter-form"
            >
              {filters}
            </RecordFilterSheet>
          </>
        ) : filters}

        <DetailCard elevation={0} variant="outlined" sx={{ flexGrow: 1 }}>
          {!phone && (
            <TableToolbar position="top">
              <DebouncedSearchInput
                placeholder={t("records.gameLogs.searchLogs")}
                onChange={(value) => {
                  table.getColumn("content")?.setFilterValue(value);
                }}
                sx={{ maxWidth: (theme) => theme.breakpoints.values.sm }}
              />
              <Box sx={{ flexGrow: 1 }} />
              {!phone && <TablePagination table={table} />}
              {!phone && <Divider flexItem orientation="vertical" />}
              <Button
                size="small"
                variant="contained"
                color="primary"
                onClick={handleDownload}
                startIcon={<DownloadIcon />}
              >
                {t("records.gameLogs.download")}
              </Button>
            </TableToolbar>
          )}
          {phone ? (
            <PhoneLogList table={table} />
          ) : (
            <LiveLogsTable
              table={table}
              config={{
                actions: [],
                fontSize: "small",
                density: "dense",
              }}
            />
          )}
          <TableToolbar position="bottom">
            <Box sx={{ flexGrow: 1 }} />
            <TablePagination table={table} />
          </TableToolbar>
        </DetailCard>
      </Stack>
      <GameLogPlayerActionMenu controller={playerActionMenu} />
    </Stack>
  );
}
