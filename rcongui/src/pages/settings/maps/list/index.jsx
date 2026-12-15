import { ButtonBase, Alert } from "@mui/material";
import { CheckCircle, RadioButtonUnchecked } from "@mui/icons-material";
import PhoneMapImage from "../PhoneMapImage";
import { mobilePrimary } from "@/components/shared/AuroraMapHeader";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import MobileHeading from "@/components/shared/MobileHeading";
import { useCallback, useState } from "react";
import { useRouteLoaderData } from "react-router-dom";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import HistoryToggleOffOutlinedIcon from "@mui/icons-material/HistoryToggleOffOutlined";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { useGlobalStore } from "@/stores/global-state";
import { getMapEnvironmentLabel, getMapModeLabel } from "@/utils/mapLabels";
import {
  getMapLayerImageSrc,
  unifiedGamemodeName,
} from "../objectives/helpers";
import { MapFilter } from "../MapFilter";
import { MapList } from "../MapList";
import { MapChangeListItem } from "../MapListItem";
import { mapsManagerMutationOptions, mapsManagerQueryKeys } from "../queries";

function MapStateCard({
  eyebrow,
  mapLayer,
  actionLabel,
  actionIcon,
  onAction,
}) {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  const isWardogs = useTheme().frontline?.appearance?.preset === "wardogs";
  if (!mapLayer) return null;
  const mode = unifiedGamemodeName(mapLayer.game_mode);

  if (phone)
    return (
      <Box
        component="article"
        sx={{
          position: "relative",
          isolation: "isolate",
          minWidth: 0,
          borderRadius: "14px",
          overflow: "hidden",
          bgcolor: "#141519",
          color: "#fff",
        }}
      >
        <Box
          component="img"
          src={getMapLayerImageSrc(mapLayer)}
          alt=""
          sx={{
            width: "100%",
            height: "100%",
            inset: 0,
            position: "absolute",
            objectFit: "cover",
            zIndex: -2,
          }}
        />
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            zIndex: -1,
            background:
              "linear-gradient(180deg,rgba(0,0,0,.62),rgba(7,8,11,.34) 25%,rgba(7,8,11,.84) 56%,#141519 100%)",
          }}
        />
        <Stack
          spacing={0.5}
          sx={{
            height: "100%",
            p: 1.25,
            justifyContent: "space-between",
            textShadow: "0 1px 5px #000",
          }}
        >
          <Typography sx={{ fontSize: 13, fontWeight: 650, pb: 3 }}>
            {eyebrow}
          </Typography>
          <Typography component="h2" sx={{ fontSize: 20, fontWeight: 750 }}>
            {mapLayer.map.pretty_name}
          </Typography>
          <Typography variant="caption" sx={{ flex: 1, pb: 0.5 }}>
            {getMapModeLabel(t, mode)} ·{" "}
            {getMapEnvironmentLabel(t, mapLayer.environment)}
          </Typography>
          <Button
            onClick={() => onAction(mapLayer)}
            color="primary"
            startIcon={actionIcon}
            sx={{ bgcolor: "action.selected", px: 0.5 }}
          >
            {actionLabel}
          </Button>
        </Stack>
      </Box>
    );
  if (isWardogs)
    return (
      <Box
        component="article"
        sx={{
          containerType: "inline-size",
          containerName: "wardogs-map-card",
          minWidth: 0,
          p: { xs: 2, md: 3 },
          border: "1px solid",
          borderColor: "divider",
          borderRadius: "12px",
          bgcolor: "background.paper",
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "80px minmax(0, 1fr)",
            columnGap: 2,
            rowGap: 2,
            alignItems: "center",
            height: "100%",
            "@container wardogs-map-card (min-width: 480px)": {
              gridTemplateColumns: "80px minmax(0, 1fr) 212px",
              "& > .MuiButton-root": { gridColumn: "auto" },
            },
          }}
        >
          <Box
            component="img"
            src={getMapLayerImageSrc(mapLayer)}
            alt=""
            sx={{
              width: 80,
              height: 80,
              objectFit: "cover",
              borderRadius: "8px",
              flexShrink: 0,
            }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="overline" color="text.secondary">
              {eyebrow}
            </Typography>
            <Typography
              component="h2"
              sx={{ fontSize: 24, fontWeight: 500, my: 0.5 }}
            >
              {mapLayer.map.pretty_name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {getMapModeLabel(t, mode)} ·{" "}
              {getMapEnvironmentLabel(t, mapLayer.environment)}
            </Typography>
          </Box>
          <Button
            variant="outlined"
            color="inherit"
            onClick={() => onAction(mapLayer)}
            startIcon={actionIcon}
            sx={{
              gridColumn: "1 / -1",
              justifySelf: "center",
              width: 212,
              maxWidth: "100%",
            }}
          >
            {actionLabel}
          </Button>
        </Box>
      </Box>
    );

  return (
    <Box
      data-theme-surface="panel"
      component="article"
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "104px minmax(0, 1fr)",
          sm: "150px minmax(0, 1fr) auto",
        },
        minHeight: { xs: 104, sm: 118 },
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
      }}
    >
      <Box
        component="img"
        src={getMapLayerImageSrc(mapLayer)}
        alt=""
        sx={{
          width: "100%",
          height: "100%",
          minHeight: { xs: 104, sm: 118 },
          objectFit: "cover",
        }}
      />
      <Stack
        justifyContent="center"
        sx={{ px: { xs: 1.5, sm: 2 }, minWidth: 0 }}
      >
        <Typography variant="overline" color="primary.main">
          {eyebrow}
        </Typography>
        <Typography variant="h6" fontWeight={850} noWrap>
          {mapLayer.map.pretty_name}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap>
          {getMapModeLabel(t, mode)}
          {mode === "offensive" && mapLayer.attackers
            ? ` (${mapLayer.attackers})`
            : ""}{" "}
          · {getMapEnvironmentLabel(t, mapLayer.environment)}
        </Typography>
      </Stack>
      <Button
        variant="text"
        color="primary"
        onClick={() => onAction(mapLayer)}
        startIcon={actionIcon}
        sx={{
          minWidth: { sm: 162 },
          borderLeft: { sm: "1px solid" },
          borderTop: { xs: "1px solid", sm: 0 },
          borderColor: "divider",
          gridColumn: { xs: "1 / -1", sm: "auto" },
          minHeight: 48,
        }}
      >
        {actionLabel}
      </Button>
    </Box>
  );
}

function ImpactMetric({ icon, label, value }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center">
      <Box
        sx={{ color: "primary.main", display: "grid", placeItems: "center" }}
      >
        {icon}
      </Box>
      <Box>
        <Typography variant="overline" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="body2" fontWeight={850}>
          {value}
        </Typography>
      </Box>
    </Stack>
  );
}

const MapListPage = () => {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  const isWardogs = useTheme().frontline?.appearance?.preset === "wardogs";
  const { maps } = useRouteLoaderData("maps");
  const [choice, setChoice] = useState(null);
  const [quickMap, setQuickMap] = useState(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [mapToConfirm, setMapToConfirm] = useState(null);
  const [filteredMaps, setFilteredMaps] = useState(maps);
  const serverState = useGlobalStore((state) => state.serverState);
  const gameState = useGlobalStore((state) => state.gameState);
  const status = useGlobalStore((state) => state.status);
  const queryClient = useQueryClient();

  const { mutate: changeMap, isPending } = useMutation({
    ...mapsManagerMutationOptions.changeMap,
    onSuccess: (response) => {
      const mapName = response.arguments.map_name;
      queryClient.invalidateQueries({
        queryKey: mapsManagerQueryKeys.gameState,
      });
      toast.success(t("maps.changed", { map: mapName }), {
        toastId: "map-change-success",
      });
      setConfirmDialogOpen(false);
      setMapToConfirm(null);
    },
    onError: (error) => {
      toast.error(
        <div>
          <span>{error.name}</span>
          <p>{error.message}</p>
        </div>,
        { toastId: "map-change-error" }
      );
      setConfirmDialogOpen(false);
    },
  });

  const openConfirmation = (mapLayer) => {
    setMapToConfirm(mapLayer);
    setConfirmDialogOpen(true);
  };
  const closeConfirmation = () => {
    if (isPending) return;
    setConfirmDialogOpen(false);
    setMapToConfirm(null);
  };
  const confirmMapChange = () => {
    if (mapToConfirm) changeMap(mapToConfirm.mapId || mapToConfirm.id);
  };
  const handleFilterChange = useCallback(
    (nextMaps) => setFilteredMaps(nextMaps),
    []
  );

  const picked =
    quickMap?.layer ?? (choice && filteredMaps.find((m) => m.id === choice));
  const currentPlayers = status?.current_players;
  const maxPlayers = status?.max_players;
  const playerImpact =
    currentPlayers != null
      ? maxPlayers != null
        ? `${currentPlayers} / ${maxPlayers}`
        : String(currentPlayers)
      : t("common.unknown");

  return (
    <Box
      data-testid="map-change-workbench"
      sx={{
        width: "auto",
        minWidth: 0,
        maxWidth: 1540,
        mx: "auto",
        pb: 3,
        "& .MuiButton-root, & .MuiIconButton-root, & .MuiOutlinedInput-root, & .MuiOutlinedInput-notchedOutline, & .MuiPaper-root":
          { borderRadius: 0 },
      }}
    >
      {phone ? (
        <Box sx={{ mb: 1 }}>
          <MobileHeading
            title={t("maps.changeWorkbench.title")}
            subtitle={t("maps.changeWorkbench.subtitle")}
          />
        </Box>
      ) : (
        <Box component="header" sx={{ mb: 1.5 }}>
          <Typography
            variant="overline"
            color="primary.main"
            sx={{ display: "block", letterSpacing: "0.08em", mb: 0.25 }}
          >
            {t("maps.changeWorkbench.eyebrow")}
          </Typography>
          <Typography component="h1" variant="h4" fontWeight={850}>
            {t("maps.changeWorkbench.title")}
          </Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mt: 0.5, maxWidth: 880 }}
          >
            {t("maps.changeWorkbench.subtitle")}
          </Typography>
        </Box>
      )}

      {phone && gameState && (
        <Box sx={{ mb: 1 }}>
          {[
            [gameState.current_map, "maps.current", "maps.restart"],
            [gameState.next_map, "maps.next", "maps.changeWorkbench.switchNow"],
          ].map(
            ([layer, label, action]) =>
              layer && (
                <Stack
                  key={label}
                  component={ButtonBase}
                  type="button"
                  aria-pressed={quickMap?.label === label}
                  onClick={() => {
                    setChoice(null);
                    setQuickMap(
                      quickMap?.label === label
                        ? null
                        : { layer, label, action }
                    );
                  }}
                  direction="row"
                  gap={1.5}
                  alignItems="center"
                  sx={{
                    py: 1,
                    width: "100%",
                    textAlign: "left",
                    px: 1,
                    borderRadius: 2,
                    bgcolor:
                      quickMap?.label === label
                        ? "action.selected"
                        : "transparent",
                    borderBottom: "1px solid",
                    borderColor: "divider",
                  }}
                >
                  <PhoneMapImage
                    layer={layer}
                    sx={{
                      width: "clamp(50px, 17vw, 72px)",
                      flexShrink: 0,
                      height: 49,
                      borderRadius: "9px",
                      objectFit: "cover",
                    }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ fontSize: 13, color: "text.secondary" }}>
                      {t(label)}
                    </Box>
                    <Box sx={{ fontSize: 16, fontWeight: 700 }}>
                      {layer.map.pretty_name}
                    </Box>
                    <Box sx={{ fontSize: 13 }}>
                      {getMapModeLabel(t, unifiedGamemodeName(layer.game_mode))}{" "}
                      · {getMapEnvironmentLabel(t, layer.environment)}
                    </Box>
                  </Box>
                  {quickMap?.label === label ? (
                    <CheckCircle color="primary" />
                  ) : (
                    <RadioButtonUnchecked />
                  )}
                </Stack>
              )
          )}
        </Box>
      )}
      {!phone && gameState && (
        <Box
          component="section"
          aria-label={t("maps.changeWorkbench.liveState")}
          sx={{
            display: "grid",
            gridTemplateColumns: phone
              ? "repeat(2,minmax(0,1fr))"
              : isWardogs
              ? "repeat(auto-fit, minmax(min(100%, 360px), 1fr))"
              : { xs: "1fr", lg: "1fr 1fr" },
            gap: phone ? 1 : isWardogs ? 2 : 1.5,
            mb: phone ? 1.5 : isWardogs ? 3 : 1.5,
          }}
        >
          <MapStateCard
            eyebrow={t("maps.current")}
            mapLayer={gameState.current_map}
            actionLabel={t("maps.restart")}
            actionIcon={<RestartAltIcon />}
            onAction={openConfirmation}
          />
          <MapStateCard
            eyebrow={t("maps.next")}
            mapLayer={gameState.next_map}
            actionLabel={t("maps.changeWorkbench.switchNow")}
            actionIcon={<PlayArrowIcon />}
            onAction={openConfirmation}
          />
        </Box>
      )}

      <Box
        data-theme-surface="panel"
        component="section"
        className="wardogs-map-catalog"
        sx={{
          border: "1px solid",
          borderColor: "divider",
          bgcolor: "background.paper",
        }}
      >
        {!phone && (
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            gap={1}
            sx={{
              px: 2,
              py: 1.5,
              borderBottom: "1px solid",
              borderColor: "divider",
              bgcolor: "background.default",
            }}
          >
            <Box>
              <Typography component="h2" variant="h6" fontWeight={850}>
                {t("maps.changeWorkbench.catalogTitle")}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {t("maps.changeWorkbench.catalogDescription")}
              </Typography>
            </Box>
            <Typography variant="overline" color="primary.main">
              {t("maps.rotationWorkbench.results", {
                count: filteredMaps.length,
              })}
            </Typography>
          </Stack>
        )}
        <MapFilter maps={maps} onFilterChange={handleFilterChange} compact />
        <Box sx={{ p: 1 }}>
          {phone && filteredMaps.length ? (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit,minmax(min(44%,160px),1fr))",
                gap: 1.4,
              }}
            >
              {filteredMaps.map((layer) => (
                <ButtonBase
                  type="button"
                  key={layer.id}
                  aria-pressed={choice === layer.id}
                  onClick={() => {
                    setQuickMap(null);
                    setChoice(layer.id);
                  }}
                  sx={{
                    position: "relative",
                    alignItems: "end",
                    justifyContent: "start",
                    p: 1.5,
                    textAlign: "left",
                    minHeight: 135,
                    borderRadius: "14px !important",
                    border: "2px solid",
                    borderColor:
                      choice === layer.id ? "primary.main" : "divider",
                    color: "#fff",
                    overflow: "hidden",
                    isolation: "isolate",
                    pt: 5,
                  }}
                >
                  <PhoneMapImage layer={layer} background />
                  <Box
                    sx={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      filter: "drop-shadow(0 1px 3px #000)",
                    }}
                  >
                    {choice === layer.id ? (
                      <CheckCircle color="primary" />
                    ) : (
                      <RadioButtonUnchecked />
                    )}
                  </Box>
                  <Box sx={{ textShadow: "0 1px 3px #000" }}>
                    <Box sx={{ fontSize: 18, fontWeight: 700 }}>
                      {layer.map.pretty_name}
                    </Box>
                    {getMapModeLabel(t, unifiedGamemodeName(layer.game_mode))}
                    {layer.game_mode === "offensive" && layer.attackers
                      ? ` (${layer.attackers})`
                      : ""}{" "}
                    · {getMapEnvironmentLabel(t, layer.environment)}
                  </Box>
                </ButtonBase>
              ))}
            </Box>
          ) : (
            <MapList
              maps={filteredMaps}
              renderItem={(mapLayer) => (
                <MapChangeListItem
                  mapLayer={mapLayer}
                  key={mapLayer.id}
                  onClick={openConfirmation}
                  title={t("maps.changeWorkbench.selectMap", {
                    map: mapLayer.map.pretty_name,
                  })}
                />
              )}
            />
          )}
        </Box>
      </Box>
      {phone && picked && (
        <Box data-phone-footer="">
          <Alert severity="warning" sx={{ mb: 1 }}>
            {t("mobileLive.matchEnds")}
          </Alert>
          <Button
            variant="contained"
            sx={mobilePrimary}
            onClick={() => openConfirmation(picked)}
          >
            {quickMap ? t(quickMap.action) : t("mobileLive.reviewMap")} ·{" "}
            {picked.map.pretty_name}
          </Button>
        </Box>
      )}
      <Dialog
        open={confirmDialogOpen}
        onClose={closeConfirmation}
        fullWidth
        maxWidth="sm"
        aria-labelledby="map-change-dialog-title"
        aria-describedby="map-change-dialog-description"
        PaperProps={{ sx: { borderRadius: 0 } }}
      >
        <DialogTitle
          id="map-change-dialog-title"
          sx={{ borderBottom: "1px solid", borderColor: "divider" }}
        >
          <Stack direction="row" spacing={1} alignItems="center">
            <WarningAmberOutlinedIcon color="warning" />
            <Box>
              <Typography variant="overline" color="warning.main">
                {t("maps.changeWorkbench.immediateAction")}
              </Typography>
              <Typography component="span" variant="h6" display="block">
                {t("maps.setCurrent", {
                  map:
                    mapToConfirm?.pretty_name ??
                    mapToConfirm?.map?.pretty_name ??
                    "",
                })}
              </Typography>
            </Box>
          </Stack>
        </DialogTitle>
        <DialogContent sx={{ pt: "20px !important" }}>
          <Typography
            id="map-change-dialog-description"
            variant="body2"
            color="text.secondary"
          >
            {t("maps.timerNotice")}
          </Typography>

          {mapToConfirm && (
            <Box
              data-theme-surface="panel"
              sx={{
                mt: 2,
                display: "grid",
                gridTemplateColumns: "112px minmax(0, 1fr)",
                border: "1px solid",
                borderColor: "divider",
              }}
            >
              <Box
                component="img"
                src={getMapLayerImageSrc(mapToConfirm)}
                alt=""
                sx={{
                  width: "100%",
                  height: "100%",
                  minHeight: 96,
                  objectFit: "cover",
                }}
              />
              <Stack justifyContent="center" sx={{ px: 2 }}>
                <Typography variant="h6" fontWeight={850}>
                  {mapToConfirm.map.pretty_name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {getMapModeLabel(
                    t,
                    unifiedGamemodeName(mapToConfirm.game_mode)
                  )}{" "}
                  · {getMapEnvironmentLabel(t, mapToConfirm.environment)}
                </Typography>
              </Stack>
            </Box>
          )}

          <Box
            data-theme-surface="panel"
            sx={{
              mt: 2,
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
              gap: 1.5,
              p: 1.5,
              border: "1px solid",
              borderColor: "divider",
              bgcolor: "background.default",
            }}
          >
            <ImpactMetric
              icon={<PeopleAltOutlinedIcon fontSize="small" />}
              label={t("maps.changeWorkbench.playersAffected")}
              value={playerImpact}
            />
            <ImpactMetric
              icon={<HistoryToggleOffOutlinedIcon fontSize="small" />}
              label={t("maps.changeWorkbench.countdown")}
              value={t("maps.changeWorkbench.seconds", { count: 60 })}
            />
            <ImpactMetric
              icon={<MapOutlinedIcon fontSize="small" />}
              label={t("maps.changeWorkbench.targetServer")}
              value={serverState?.name || t("common.unknown")}
            />
          </Box>
        </DialogContent>
        <DialogActions
          sx={{ p: 2, borderTop: "1px solid", borderColor: "divider" }}
        >
          <Button
            onClick={closeConfirmation}
            color="inherit"
            disabled={isPending}
          >
            {t("common.cancel")}
          </Button>
          <Button
            onClick={confirmMapChange}
            color="warning"
            variant="contained"
            startIcon={
              isPending ? <CircularProgress size={18} /> : <CheckCircleIcon />
            }
            disabled={isPending}
          >
            {isPending
              ? t("common.loading")
              : t("maps.changeWorkbench.confirmSwitch")}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default MapListPage;
