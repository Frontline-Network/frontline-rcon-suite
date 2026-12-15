import { useState } from "react";
import {
  Badge,
  Box,
  ButtonBase,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import {
  CheckRounded,
  CloseRounded,
  FilterListRounded,
  GroupsOutlined,
  PauseRounded,
  PlayArrowRounded,
  SearchRounded,
  TextFieldsRounded,
  TuneRounded,
} from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import MobileSheet from "@/components/shared/MobileSheet";
import PhoneSearch from "@/components/shared/PhoneSearch";
import {
  PhoneRow,
  PhoneSegments,
  phonePanel,
} from "@/components/shared/PhoneControls";

export default function PhoneLogTools({
  count,
  paused,
  onPauseToggle,
  search,
  onSearch,
  onShowPlayers,
  filter,
  choices,
  onFilter,
  hasExtraFilters,
  onAdvanced,
  onConfigure,
  settingsBusy,
}) {
  const { t } = useTranslation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const label = (key) => t(key === "all" ? "common.all" : `views.live.${key}`);
  const quick = [
    "all",
    "chat",
    filter && !["all", "chat"].includes(filter) ? filter : "admin",
  ];
  const statusColor = paused ? "warning.light" : "success.light";
  const closeMenu = () => setMenuOpen(false);
  const openSection = (open) => {
    closeMenu();
    open();
  };
  return (
    <Stack gap={1} sx={{ mb: 1.5 }}>
      <Stack direction="row" alignItems="center" gap={0.5}>
        <Stack
          direction="row"
          alignItems="center"
          flexWrap="wrap"
          sx={{ flex: 1, minWidth: 0, columnGap: 1.25, pl: 0.5 }}
        >
          <Stack
            direction="row"
            alignItems="center"
            gap={0.8}
            sx={{ color: statusColor, fontWeight: 650, fontSize: 15 }}
          >
            <Box
              sx={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                bgcolor: "currentColor",
              }}
            />
            {t(paused ? "liveLogFeed.paused" : "views.live.liveNow")}
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {t("mobileLive.events", { count })}
          </Typography>
        </Stack>
        <IconButton
          aria-label={t(paused ? "liveLogFeed.resume" : "liveLogFeed.pause")}
          color={paused ? "primary" : "inherit"}
          onClick={onPauseToggle}
          sx={{ bgcolor: "action.selected", borderRadius: "50% !important" }}
        >
          {paused ? <PlayArrowRounded /> : <PauseRounded />}
        </IconButton>
        <IconButton
          aria-label={t(
            searchOpen || search ? "common.close" : "views.live.searchLogs"
          )}
          aria-expanded={searchOpen || !!search}
          color={searchOpen || search ? "primary" : "inherit"}
          onClick={() => {
            if (search) onSearch("");
            setSearchOpen(!(searchOpen || search));
          }}
        >
          {searchOpen || search ? <CloseRounded /> : <SearchRounded />}
        </IconButton>
        <IconButton
          aria-label={t("mobileLive.players")}
          onClick={onShowPlayers}
        >
          <GroupsOutlined />
        </IconButton>
      </Stack>
      {(searchOpen || search) && (
        <PhoneSearch
          label={t("views.live.searchLogs")}
          value={search}
          autoFocus={!search}
          onChange={onSearch}
        />
      )}
      <Stack direction="row" alignItems="center" gap={1}>
        <PhoneSegments
          label={t("views.live.eventFilters")}
          options={quick.map((value) => ({ value, label: label(value) }))}
          value={filter}
          onChange={onFilter}
        />
        <IconButton
          aria-label={t("views.live.eventFilters")}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-description={
            hasExtraFilters ? t("mobileLive.extraFilters") : undefined
          }
          onClick={() => setMenuOpen(true)}
          sx={{
            ...phonePanel,
            width: 52,
            height: 52,
            borderRadius: "12px !important",
            color: hasExtraFilters ? "primary.main" : "text.primary",
          }}
        >
          <Badge color="primary" variant="dot" invisible={!hasExtraFilters}>
            <FilterListRounded />
          </Badge>
        </IconButton>
      </Stack>
      <MobileSheet
        open={menuOpen}
        title={t("views.live.eventFilters")}
        onClose={closeMenu}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(2,minmax(0,1fr))",
            gap: 1,
            px: 0.5,
            mb: 1.5,
          }}
        >
          {choices.map((key) => (
            <ButtonBase
              key={key}
              aria-pressed={filter === key}
              onClick={() => {
                onFilter(key);
                closeMenu();
              }}
              sx={{
                ...phonePanel,
                minHeight: 50,
                p: 1,
                gap: 0.75,
                fontSize: 16,
                borderRadius: "12px",
                fontWeight: 550,
                "&[aria-pressed=true]": {
                  color: "primary.light",
                  borderColor: "primary.main",
                  bgcolor: "action.selected",
                },
              }}
            >
              {filter === key && <CheckRounded fontSize="small" />}
              {label(key)}
            </ButtonBase>
          ))}
        </Box>
        <PhoneRow
          icon={<TuneRounded color="primary" />}
          title={t("views.live.advancedFilters")}
          detail={hasExtraFilters ? t("mobileLive.extraFilters") : undefined}
          aria-haspopup="dialog"
          onClick={() => openSection(onAdvanced)}
        />
        <PhoneRow
          icon={<TextFieldsRounded color="primary" />}
          title={t("views.live.configureLogDisplay")}
          disabled={settingsBusy}
          aria-haspopup="dialog"
          onClick={() => openSection(onConfigure)}
        />
      </MobileSheet>
    </Stack>
  );
}
