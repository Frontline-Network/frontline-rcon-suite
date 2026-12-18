import useAuroraPhone from "@/hooks/useAuroraPhone";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Box,
  Button,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { Add, Remove, CenterFocusStrong } from "@mui/icons-material";
import { getThemeTeamColor } from "@/themes/teamColors";
import { getLiveMapArtwork } from "@/utils/map-images.mjs";
import { mapArtworkBounds, projectionReady } from "./geometry.mjs";
import {
  fitCamera,
  fullView,
  pointerOnMap,
  sectorCamera,
  wheelZoomFactor,
  zoomCamera,
} from "./interaction.mjs";
import RoundOverlay from "./RoundOverlay";
import SectorRails, { mapGrid } from "./SectorRails";

export default function TacticalMap({
  frame,
  board,
  view = fullView,
  onFullView,
  filters,
  sectorFocus,
  players,
  selected,
  following,
  onSelect,
  onManualNavigate,
  trails,
  events,
  animateConnections = true,
  connectionSpeed = 1,
  showPlayers,
  encounter,
  t,
}) {
  const theme = useTheme();
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [camera, setCamera] = useState({ x: 0, y: 0, scale: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const drag = useRef(null);
  const svg = useRef(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setCanvasWidth(entry.contentRect.width)
    );
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, []);
  const detail = Math.max(
    1,
    Math.min(1.7, (view.width / (canvasWidth || view.width)) * 0.79)
  );
  const nameLabel = useRef(null);
  const [nameWidth, setNameWidth] = useState(120);
  const mapId = frame?.map?.id;
  const bounded = Boolean(board);
  const limit = useCallback(
    (next) => (bounded ? fitCamera(next, view) : next),
    [bounded, view]
  );
  useEffect(() => {
    drag.current = null;
    setIsDragging(false);
    setCamera({ x: 0, y: 0, scale: 1 });
  }, [mapId]);
  useEffect(() => {
    if (!sectorFocus || sectorFocus.round !== frame?.round_id) return;
    setCamera(sectorCamera(sectorFocus, view));
    svg.current?.scrollIntoView?.({ block: "nearest" });
  }, [sectorFocus, frame?.round_id, view]);
  useEffect(() => {
    const element = svg.current;
    const onWheel = (event) => {
      const anchor = pointerOnMap(element, event.clientX, event.clientY);
      if (!anchor || !event.deltaY) return;
      event.preventDefault();
      onManualNavigate();
      setCamera((c) =>
        limit(
          zoomCamera(
            c,
            wheelZoomFactor(
              event.deltaY,
              event.deltaMode,
              element.clientHeight
            ),
            anchor
          )
        )
      );
    };
    // React's delegated wheel handler can be passive. This listener must be
    // non-passive so zooming the map never also scrolls the page underneath it.
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [onManualNavigate, limit]);
  const selectedPlayer = players.find((p) => p.player_id === selected);
  const selectedCharacters = Array.from(selectedPlayer?.name || "");
  const selectedName =
    selectedCharacters.length > 32
      ? selectedCharacters.slice(0, 31).join("") + "…"
      : selectedCharacters.join("");
  const target = selectedPlayer?.map_position;
  useEffect(() => {
    if (following && target)
      setCamera((c) =>
        limit({
          ...c,
          x: 0.5 - target.x * c.scale,
          y: 0.5 - target.y * c.scale,
        })
      );
  }, [following, target?.x, target?.y, limit]);
  const calibrated = projectionReady(frame?.calibration);
  const encounterPoint =
    calibrated && encounter?.round_id === frame?.round_id
      ? encounter.map_position
      : null;
  const { image, headquarters, grid } = getLiveMapArtwork(frame?.map);
  const artworkBounds = mapArtworkBounds(headquarters, frame?.calibration);
  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (active && nameLabel.current)
        setNameWidth(Math.ceil(nameLabel.current.getComputedTextLength()));
    };
    measure();
    document.fonts?.ready.then(measure);
    return () => {
      active = false;
    };
  }, [
    selected,
    selectedName,
    showPlayers,
    calibrated,
    theme.typography.fontFamily,
  ]);
  const phone = useAuroraPhone();
  const hasSectors = Boolean(board?.sectors.length);
  const zoom = (factor) => {
    onManualNavigate();
    setCamera((c) => limit(zoomCamera(c, factor)));
  };
  const reset = () => {
    onManualNavigate();
    setCamera({ x: 0, y: 0, scale: 1 });
  };
  const onDown = (e) => {
    if (!e.isPrimary || ![0, 1].includes(e.button) || drag.current) return;
    const point = pointerOnMap(svg.current, e.clientX, e.clientY);
    if (!point) return;
    drag.current = {
      id: e.pointerId,
      button: e.button,
      startX: e.clientX,
      startY: e.clientY,
      point,
      moved: false,
      playerId: e.target.closest("[data-player-id]")?.dataset.playerId,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    const gesture = drag.current;
    if (!gesture || gesture.id !== e.pointerId) return;
    if (
      !gesture.moved &&
      Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) < 4
    )
      return;
    const point = pointerOnMap(svg.current, e.clientX, e.clientY);
    if (!point) return;
    if (!gesture.moved) onManualNavigate();
    gesture.moved = true;
    const dx = point.x - gesture.point.x,
      dy = point.y - gesture.point.y;
    gesture.point = point;
    setCamera((c) => limit({ ...c, x: c.x + dx, y: c.y + dy }));
  };
  const endGesture = (e, cancelled = false) => {
    const gesture = drag.current;
    if (!gesture || gesture.id !== e.pointerId) return;
    drag.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    if (
      !cancelled &&
      !gesture.moved &&
      gesture.button === 0 &&
      gesture.playerId
    )
      onSelect(gesture.playerId);
  };
  return (
    <Box
      data-theme-surface="panel"
      data-testid="map-surface"
      sx={{
        position: "relative",
        ...mapGrid(
          hasSectors && board.map.orientation === "vertical",
          hasSectors,
          showPlayers,
          phone
        ),
        border: 1,
        borderColor: "divider",
        bgcolor: "background.default",
        overflow: "hidden",
        // Keyboard focus surrounds only the point, not point plus nameplate.
        "& [data-testid='player-map-marker']:focus-visible [data-marker-focus-ring]":
          {
            opacity: 1,
          },
      }}
    >
      <Stack
        direction="row"
        useFlexGap
        flexWrap="wrap"
        alignItems="center"
        sx={{
          gridArea: "tools",
          minWidth: 0,
          bgcolor: "background.paper",
          p: 1,
          gap: 1,
          borderTop: phone ? 1 : 0,
          borderBottom: phone ? 0 : 1,
          borderColor: "divider",
        }}
      >
        {filters}
        <Stack
          direction="row"
          gap={0.75}
          alignItems="center"
          flexWrap="wrap"
          sx={{
            flex: filters ? "1 1 372px" : "1 1 auto",
            justifyContent: "space-between",
          }}
        >
          {board && onFullView && phone && (
            <Button
              size="small"
              variant="outlined"
              sx={{ px: 1, minHeight: 40 }}
              onClick={() => {
                reset();
                onFullView(view !== fullView);
              }}
            >
              {view === fullView ? board.t.field : board.t.full}
            </Button>
          )}
          {board && onFullView && !phone && (
            <ToggleButtonGroup
              exclusive
              size="small"
              color="primary"
              value={view === fullView ? "full" : "field"}
              onChange={(_, option) => {
                if (!option) return;
                reset();
                onFullView(option === "full");
              }}
              sx={{
                "& .MuiToggleButton-root": {
                  textTransform: "none",
                  fontSize: 13,
                  fontWeight: 700,
                  px: 1.5,
                  py: 0.5,
                  minHeight: 34,
                },
              }}
            >
              <ToggleButton value="field">{board.t.field}</ToggleButton>
              <ToggleButton value="full">{board.t.full}</ToggleButton>
            </ToggleButtonGroup>
          )}
          <Stack
            direction="row"
            alignItems="center"
            sx={{
              ml: "auto",
              "& .MuiIconButton-root": {
                width: phone ? 40 : 32,
                height: phone ? 40 : 32,
                color: "text.primary",
              },
            }}
          >
            <IconButton
              title={t("zoomOut")}
              aria-label={t("zoomOut")}
              onClick={() => zoom(1 / 1.5)}
            >
              <Remove fontSize="small" />
            </IconButton>
            <Typography
              variant="caption"
              sx={{
                minWidth: 44,
                textAlign: "center",
                fontVariantNumeric: "tabular-nums",
                fontWeight: 700,
              }}
            >
              {Math.round(camera.scale * 100)} %
            </Typography>
            <IconButton
              title={t("zoomIn")}
              aria-label={t("zoomIn")}
              onClick={() => zoom(1.5)}
            >
              <Add fontSize="small" />
            </IconButton>
            <Box
              sx={{
                mx: 0.5,
                height: 18,
                borderLeft: 1,
                borderColor: "divider",
              }}
            />
            <IconButton
              title={t("resetView")}
              aria-label={t("resetView")}
              onClick={reset}
            >
              <CenterFocusStrong fontSize="small" />
            </IconButton>
          </Stack>
        </Stack>
      </Stack>
      {hasSectors && (
        <SectorRails
          board={board}
          camera={camera}
          view={view}
          players={showPlayers ? players : null}
          unavailable={calibrated ? null : t("projectionMissing")}
        />
      )}
      <svg
        ref={svg}
        viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
        role="group"
        aria-label={t("mapLabel")}
        style={{
          gridArea: "map",
          minWidth: 0,
          display: "block",
          width: "100%",
          aspectRatio: `${view.width} / ${view.height}`,
          overflow: "hidden",
          touchAction: "none",
          userSelect: "none",
          cursor: isDragging ? "grabbing" : "grab",
        }}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(e) => endGesture(e)}
        onPointerCancel={(e) => endGesture(e, true)}
        onLostPointerCapture={(e) => endGesture(e, true)}
      >
        <g
          data-testid="map-camera"
          transform={`translate(${camera.x * 1000} ${camera.y * 1000}) scale(${
            camera.scale
          })`}
        >
          {image && (
            <image href={image} {...artworkBounds} preserveAspectRatio="none" />
          )}
          {grid && (!board || board.small) && (
            <g
              pointerEvents="none"
              aria-hidden="true"
              data-testid="live-map-grid"
            >
              {Array.from({ length: 10 }, (_, i) => (
                <g key={i}>
                  {i > 0 && (
                    <path
                      d={`M ${i * 100} 0 v 1000 M 0 ${i * 100} h 1000`}
                      stroke="white"
                      strokeOpacity="0.55"
                      strokeWidth="1"
                    />
                  )}
                  <g
                    fill="white"
                    stroke="#222"
                    strokeWidth="2"
                    paintOrder="stroke"
                    fontSize="15"
                    fontWeight="bold"
                  >
                    <text x={i * 100 + 9} y="23">
                      {String.fromCharCode(65 + i)}
                    </text>
                    <text x="9" y={i * 100 + 45}>
                      {i + 1}
                    </text>
                  </g>
                </g>
              ))}
            </g>
          )}
          {headquarters && !board && (
            <image
              href={headquarters}
              {...artworkBounds}
              preserveAspectRatio="none"
              pointerEvents="none"
              aria-hidden="true"
            />
          )}
          {board && (
            <RoundOverlay
              board={board}
              zoom={camera.scale}
              detail={detail}
              unitsPerPixel={
                view.width / (canvasWidth || view.width) / camera.scale
              }
            />
          )}
          {calibrated &&
            trails.map((line, i) => (
              <polyline
                key={i}
                points={line
                  .map((p) => `${p.x * 1000},${p.y * 1000}`)
                  .join(" ")}
                fill="none"
                stroke={theme.palette.primary.main}
                strokeWidth={3 / camera.scale}
                strokeDasharray={`${8 / camera.scale} ${4 / camera.scale}`}
              />
            ))}
          {encounterPoint && (
            <g
              data-testid="encounter-marker"
              transform={`translate(${encounterPoint.x * 1000} ${
                encounterPoint.y * 1000
              })`}
            >
              <circle
                r={18 / camera.scale}
                fill="none"
                stroke={theme.palette.warning.main}
                strokeWidth={3 / camera.scale}
              />
              <text
                x={22 / camera.scale}
                y={0}
                fontSize={13 / camera.scale}
                fill={theme.palette.common.white}
                stroke={theme.palette.common.black}
                strokeWidth={3 / camera.scale}
                paintOrder="stroke"
              >
                {t("lastKnown")}
              </text>
            </g>
          )}
          {calibrated &&
            (events || []).map((event) => {
              const from = event.connection.from;
              const to = event.connection.to;
              const color = event.teamkill
                ? theme.palette.error.main
                : theme.palette.warning.main;
              const size = 9 / camera.scale;
              const duration = Math.max(0.25, 1.1 / connectionSpeed);
              const label = `${t("killConnectionLastKnown")}: ${t(
                event.teamkill ? "teamkill" : "kill"
              )} · ${event.attacker_name || event.attacker} → ${
                event.victim_name || event.victim
              }${event.weapon ? ` · ${event.weapon}` : ""}`;
              return (
                <g
                  key={`${event.id}:${event.time}`}
                  data-testid="kill-connection"
                  data-teamkill={event.teamkill ? "true" : "false"}
                  role="img"
                  aria-label={label}
                  pointerEvents="none"
                >
                  <title>
                    {t("killConnectionLastKnown")} ·{" "}
                    {t(event.teamkill ? "teamkill" : "kill")} ·{" "}
                    {event.attacker_name || event.attacker} →{" "}
                    {event.victim_name || event.victim}
                    {event.weapon ? ` · ${event.weapon}` : ""}
                  </title>
                  <line
                    x1={from.x * 1000}
                    y1={from.y * 1000}
                    x2={to.x * 1000}
                    y2={to.y * 1000}
                    fill="none"
                    stroke={color}
                    strokeWidth={2.5 / camera.scale}
                    strokeDasharray={
                      event.teamkill
                        ? `${4 / camera.scale} ${6 / camera.scale}`
                        : `${12 / camera.scale} ${8 / camera.scale}`
                    }
                    opacity={0.72}
                  />
                  {animateConnections &&
                    !reduceMotion &&
                    [0, 1, 2].map((index) => (
                      <circle
                        key={index}
                        data-testid="kill-connection-particle"
                        cx={from.x * 1000}
                        cy={from.y * 1000}
                        r={(event.teamkill ? 3.5 : 4.5) / camera.scale}
                        fill={color}
                        stroke={theme.palette.background.default}
                        strokeWidth={1 / camera.scale}
                        opacity="0"
                      >
                        <animate
                          attributeName="cx"
                          from={from.x * 1000}
                          to={to.x * 1000}
                          begin={`${index * 0.18}s`}
                          dur={`${duration}s`}
                          repeatCount="2"
                        />
                        <animate
                          attributeName="cy"
                          from={from.y * 1000}
                          to={to.y * 1000}
                          begin={`${index * 0.18}s`}
                          dur={`${duration}s`}
                          repeatCount="2"
                        />
                        <animate
                          attributeName="opacity"
                          values="0;1;1;0"
                          keyTimes="0;0.15;0.8;1"
                          begin={`${index * 0.18}s`}
                          dur={`${duration}s`}
                          repeatCount="2"
                        />
                      </circle>
                    ))}
                  <g transform={`translate(${to.x * 1000} ${to.y * 1000})`}>
                    {event.teamkill ? (
                      <path
                        d={`M ${-size} ${-size} L ${size} ${size} M ${size} ${-size} L ${-size} ${size}`}
                        fill="none"
                        stroke={color}
                        strokeWidth={3 / camera.scale}
                      />
                    ) : (
                      <circle
                        r={size}
                        fill="none"
                        stroke={color}
                        strokeWidth={3 / camera.scale}
                      />
                    )}
                  </g>
                </g>
              );
            })}
          {calibrated &&
            showPlayers &&
            players
              .filter((p) => p.map_position)
              .map((p) => {
                const size =
                  (p.player_id === selected
                    ? 7
                    : board
                    ? Math.min(
                        5.5,
                        (4.5 * view.width) / (canvasWidth || view.width)
                      )
                    : 6) / camera.scale;
                const color = getThemeTeamColor(theme, p.team);
                const right =
                  (1 -
                    view.x / 1000 -
                    camera.x -
                    p.map_position.x * camera.scale) *
                  1000;
                const labelX = right < nameWidth + 32 ? -nameWidth - 30 : 16;
                return (
                  <g
                    key={p.player_id}
                    transform={`translate(${p.map_position.x * 1000} ${
                      p.map_position.y * 1000
                    })`}
                    role="button"
                    data-testid="player-map-marker"
                    data-player-id={p.player_id}
                    tabIndex={0}
                    aria-label={`${p.name} · ${p.team} · ${p.unit_name || "–"}`}
                    aria-pressed={selected === p.player_id}
                    style={{
                      cursor: isDragging ? "grabbing" : "pointer",
                      outline: "none",
                    }}
                    onClick={(e) => {
                      // Pointer clicks are handled on release because pointer
                      // capture retargets them to the SVG. Keep AT activation.
                      if (e.detail === 0) onSelect(p.player_id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(p.player_id);
                      }
                    }}
                  >
                    <rect
                      data-marker-focus-ring="true"
                      x={-14 / camera.scale}
                      y={-14 / camera.scale}
                      width={28 / camera.scale}
                      height={28 / camera.scale}
                      fill="none"
                      stroke={theme.palette.primary.main}
                      strokeWidth={2 / camera.scale}
                      strokeDasharray={`${3 / camera.scale} ${
                        2 / camera.scale
                      }`}
                      opacity={0}
                      pointerEvents="none"
                    />
                    {selected === p.player_id && (
                      <rect
                        data-testid="player-map-selection"
                        x={-10 / camera.scale}
                        y={-10 / camera.scale}
                        width={20 / camera.scale}
                        height={20 / camera.scale}
                        fill="none"
                        stroke={color}
                        strokeWidth={1 / camera.scale}
                        pointerEvents="none"
                      />
                    )}
                    {p.team === "axis" ? (
                      <path
                        d={`M 0 ${-size} L ${size} 0 L 0 ${size} L ${-size} 0 Z`}
                        fill={color}
                        stroke={theme.palette.background.default}
                        strokeWidth={board ? size * 0.3 : 2 / camera.scale}
                      />
                    ) : (
                      <circle
                        r={size}
                        fill={color}
                        stroke={theme.palette.background.default}
                        strokeWidth={board ? size * 0.3 : 2 / camera.scale}
                      />
                    )}
                    {selected === p.player_id && (
                      <g transform={`scale(${1 / camera.scale})`}>
                        <rect
                          data-testid="player-map-nameplate"
                          x={labelX}
                          y={-12}
                          width={nameWidth + 14}
                          height={25}
                          fill={theme.palette.background.paper}
                          stroke={color}
                          strokeWidth={1}
                        />
                        <text
                          ref={nameLabel}
                          data-testid="player-map-name"
                          x={labelX + 7}
                          y={5}
                          fill={theme.palette.text.primary}
                          fontFamily={theme.typography.fontFamily}
                          fontSize={14}
                        >
                          {selectedName}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
        </g>
      </svg>
    </Box>
  );
}
