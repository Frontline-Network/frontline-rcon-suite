import RecordFilterSheet from "../RecordFilterSheet";
import { mobileSearch } from "@/components/shared/AuroraMapHeader";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import {
  Badge,
  Box,
  Button,
  Collapse,
  Divider,
  Drawer,
  IconButton,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import SearchIcon from "@mui/icons-material/Search";
import TuneIcon from "@mui/icons-material/Tune";
import { Form, useNavigation, useSubmit } from "react-router-dom";
import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const PlayerAdvancedFilters = lazy(() => import("./PlayerAdvancedFilters"));

export default function PlayerFiltersForm({ fields }) {
  const { t } = useTranslation();
  const submit = useSubmit();
  const form = useRef(null);
  const navigation = useNavigation();
  const phone = useAuroraPhone();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));
  const hasAdvancedFilters = Boolean(
    fields.flags?.length ||
      fields.last_seen_from ||
      fields.last_seen_till ||
      fields.blacklisted ||
      fields.exact_name_match ||
      fields.ignore_accent ||
      fields.is_watched
  );
  const [advancedOpen, setAdvancedOpen] = useState(
    !phone && hasAdvancedFilters
  );
  const [advancedLoaded, setAdvancedLoaded] = useState(
    hasAdvancedFilters || Boolean(fields.player_id || fields.country)
  );
  const [formFields, setFormFields] = useState({
    player_name: fields.player_name || "",
    player_id: fields.player_id || "",
    blacklisted: !!fields.blacklisted,
    exact_name_match: !!fields.exact_name_match,
    ignore_accent: !!fields.ignore_accent,
    is_watched: !!fields.is_watched,
    last_seen_from: fields.last_seen_from || null,
    last_seen_till: fields.last_seen_till || null,
  });
  const [selectedCountry, setSelectedCountry] = useState(fields.country);
  const [selectedEmoji, setSelectedEmoji] = useState(fields.flags);

  const advancedFilterCount = useMemo(
    () =>
      [
        selectedEmoji.length > 0,
        Boolean(selectedCountry),
        phone && Boolean(formFields.player_id),
        Boolean(formFields.last_seen_from),
        Boolean(formFields.last_seen_till),
        formFields.blacklisted,
        formFields.exact_name_match,
        formFields.ignore_accent,
        formFields.is_watched,
      ].filter(Boolean).length,
    [formFields, selectedEmoji.length, selectedCountry, phone]
  );

  const handleReset = () => {
    setFormFields({
      player_name: "",
      player_id: "",
      blacklisted: false,
      exact_name_match: false,
      ignore_accent: false,
      is_watched: false,
      last_seen_from: null,
      last_seen_till: null,
    });
    setSelectedCountry("");
    setSelectedEmoji([]);
    setAdvancedOpen(false);
    submit(null, { method: "GET" });
  };

  const handleInputChange = (event) => {
    const { name, value, checked } = event.target;
    setFormFields((previous) => ({
      ...previous,
      [name]: event.target.type === "checkbox" ? checked : value,
    }));
  };

  return (
    <Form ref={form} id="player-records-filter-form" method="GET">
      <Stack
        data-theme-surface="panel"
        className="wardogs-player-filters"
        spacing={1}
        sx={{
          width: "100%",
          border: (theme) => `1px solid ${theme.palette.divider}`,
          borderRadius: 0,
          bgcolor: "background.paper",
          p: { xs: 1, md: 1.25 },
        }}
      >
        <Stack
          direction={phone ? "row" : { xs: "column", md: "row" }}
          spacing={phone ? 0 : 1}
          alignItems={{ xs: "stretch", md: "center" }}
          sx={
            phone
              ? {
                  ...mobileSearch,
                  "&:focus-within": { borderColor: "primary.main" },
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: "transparent !important",
                  },
                  "& fieldset": { border: "none" },
                }
              : undefined
          }
        >
          <TextField
            value={formFields.player_name}
            onChange={handleInputChange}
            label={phone ? undefined : t("records.players.playerName")}
            placeholder={phone ? t("records.players.playerName") : undefined}
            name="player_name"
            size="small"
            sx={{
              width: "100%",
              flex: phone ? "1 1 0" : { xs: "0 0 auto", md: "1 1 280px" },
              minWidth: 0,
            }}
            inputProps={{
              enterKeyHint: "search",
              ...(phone && { "aria-label": t("records.players.playerName") }),
            }}
            InputProps={{
              startAdornment: phone ? null : (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />

          {!compact ? (
            <TextField
              value={formFields.player_id}
              onChange={handleInputChange}
              label={t("records.players.playerId")}
              name="player_id"
              size="small"
              sx={{
                width: "100%",
                flex: "1 1 260px",
              }}
            />
          ) : null}

          {phone ? (
            <>
              <IconButton
                type="submit"
                disabled={navigation.state === "loading"}
                aria-label={t("common.search")}
                sx={{ order: -1, color: "text.secondary" }}
              >
                <SearchIcon />
              </IconButton>
              <IconButton
                type="button"
                aria-label={t("records.players.filters")}
                aria-expanded={advancedOpen}
                aria-controls="player-advanced-filters"
                onClick={() => {
                  setAdvancedLoaded(true);
                  setAdvancedOpen(true);
                }}
              >
                <Badge color="primary" badgeContent={advancedFilterCount}>
                  <TuneIcon />
                </Badge>
              </IconButton>
            </>
          ) : (
            <Stack
              direction="row"
              spacing={1}
              sx={{ width: { xs: "100%", md: "auto" } }}
            >
              <Button
                type="submit"
                variant="contained"
                color="primary"
                startIcon={<SearchIcon />}
                disabled={navigation.state === "loading"}
                sx={{
                  minHeight: 44,
                  minWidth: 118,
                  flex: { xs: 1, md: "0 0 auto" },
                }}
              >
                {t("common.search")}
              </Button>

              <Button
                variant="outlined"
                color="inherit"
                startIcon={
                  <Badge badgeContent={advancedFilterCount} color="primary">
                    <TuneIcon />
                  </Badge>
                }
                endIcon={
                  !compact ? (
                    <ExpandMoreIcon
                      sx={{
                        transform: advancedOpen ? "rotate(180deg)" : "none",
                        transition: (theme) =>
                          theme.transitions.create("transform"),
                      }}
                    />
                  ) : null
                }
                aria-expanded={advancedOpen}
                aria-controls="player-advanced-filters"
                onClick={() => {
                  setAdvancedLoaded(true);
                  setAdvancedOpen((value) => !value);
                }}
                sx={{
                  minHeight: 44,
                  whiteSpace: "nowrap",
                  flex: { xs: 1, md: "0 0 auto" },
                }}
              >
                {compact
                  ? t("records.players.filters")
                  : t("records.players.moreFilters")}
              </Button>
            </Stack>
          )}

          <Button
            variant="outlined"
            color="secondary"
            startIcon={<RestartAltIcon />}
            onClick={handleReset}
            disabled={navigation.state === "loading"}
            sx={{ display: { xs: "none", md: "inline-flex" }, minHeight: 40 }}
          >
            {t("records.players.reset")}
          </Button>
        </Stack>

        {!compact ? (
          <Collapse in={advancedOpen}>
            {advancedLoaded ? (
              <Suspense
                fallback={<Skeleton variant="rectangular" height={180} />}
              >
                <PlayerAdvancedFilters
                  compact={compact}
                  formFields={formFields}
                  handleInputChange={handleInputChange}
                  selectedCountry={selectedCountry}
                  selectedEmoji={selectedEmoji}
                  setFormFields={setFormFields}
                  setSelectedCountry={setSelectedCountry}
                  setSelectedEmoji={setSelectedEmoji}
                />
              </Suspense>
            ) : null}
          </Collapse>
        ) : phone ? (
          <RecordFilterSheet
            open={advancedOpen}
            onClose={() => setAdvancedOpen(false)}
            title={t("records.players.filterTitle")}
            clearLabel={t("records.players.reset")}
            onClear={handleReset}
            applyLabel={t("records.players.showResults")}
            busy={navigation.state === "loading"}
            container={() => form.current}
            formId="player-records-filter-form"
          >
            <Typography variant="body2" color="text.secondary">
              {t("records.players.filterDescription")}
            </Typography>
            {advancedLoaded ? (
              <Suspense
                fallback={
                  <Skeleton
                    variant="rectangular"
                    height={360}
                    sx={{ mt: 1.5 }}
                  />
                }
              >
                <PlayerAdvancedFilters
                  compact={compact}
                  formFields={formFields}
                  handleInputChange={handleInputChange}
                  selectedCountry={selectedCountry}
                  selectedEmoji={selectedEmoji}
                  setFormFields={setFormFields}
                  setSelectedCountry={setSelectedCountry}
                  setSelectedEmoji={setSelectedEmoji}
                />
              </Suspense>
            ) : null}
          </RecordFilterSheet>
        ) : (
          <Drawer
            anchor="bottom"
            open={advancedOpen}
            onClose={() => setAdvancedOpen(false)}
            // Keep native form submission, but don't let Modal mark the
            // entire application (including the drawer) aria-hidden.
            container={() => form.current}
            ModalProps={{ keepMounted: true }}
            PaperProps={{
              sx: {
                maxHeight: "calc(100dvh - env(safe-area-inset-top) - 16px)",
                pb: "env(safe-area-inset-bottom)",
                borderRadius: phone ? "20px 20px 0 0 !important" : 0,
                borderTop: "1px solid",
                borderColor: "divider",
              },
            }}
          >
            <Box
              role="dialog"
              aria-modal="true"
              aria-labelledby="player-filter-drawer-title"
              sx={{ display: "flex", flexDirection: "column", minHeight: 0 }}
            >
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{ px: 1.5, py: 1.25 }}
              >
                <Box>
                  <Typography
                    id="player-filter-drawer-title"
                    component="h2"
                    variant="h6"
                  >
                    {t("records.players.filterTitle")}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t("records.players.filterDescription")}
                  </Typography>
                </Box>
                <IconButton
                  onClick={() => setAdvancedOpen(false)}
                  aria-label={t("common.close")}
                  sx={{ minWidth: 44, minHeight: 44 }}
                >
                  <CloseIcon />
                </IconButton>
              </Stack>
              <Divider />
              <Box sx={{ overflowY: "auto", px: 1.5, pb: 1.5 }}>
                {advancedLoaded ? (
                  <Suspense
                    fallback={
                      <Skeleton
                        variant="rectangular"
                        height={360}
                        sx={{ mt: 1.5 }}
                      />
                    }
                  >
                    <PlayerAdvancedFilters
                      compact={compact}
                      formFields={formFields}
                      handleInputChange={handleInputChange}
                      selectedCountry={selectedCountry}
                      selectedEmoji={selectedEmoji}
                      setFormFields={setFormFields}
                      setSelectedCountry={setSelectedCountry}
                      setSelectedEmoji={setSelectedEmoji}
                    />
                  </Suspense>
                ) : null}
              </Box>
              <Divider />
              <Stack direction="row" spacing={1} sx={{ p: 1.5 }}>
                <Button
                  variant="outlined"
                  color="inherit"
                  startIcon={<RestartAltIcon />}
                  onClick={handleReset}
                  disabled={navigation.state === "loading"}
                  sx={{ minHeight: 44, flex: 1 }}
                >
                  {t("records.players.reset")}
                </Button>
                <Button
                  type="submit"
                  variant="contained"
                  startIcon={<SearchIcon />}
                  onClick={() => setAdvancedOpen(false)}
                  disabled={navigation.state === "loading"}
                  sx={{ minHeight: 44, flex: 1 }}
                >
                  {t("records.players.showResults")}
                </Button>
              </Stack>
            </Box>
          </Drawer>
        )}
      </Stack>

      <input
        type="hidden"
        name="flags"
        value={selectedEmoji.map((emoji) => emoji.native).join(",")}
      />
    </Form>
  );
}
