import { useMemo, useRef, useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import LayersOutlined from "@mui/icons-material/LayersOutlined";
import { useTranslation } from "react-i18next";
import { hqSlots } from "./headquarters.mjs";
import { getLiveMapArtwork } from "@/utils/map-images.mjs";
import { captureMarkers } from "./capture-markers.mjs";
import { SectorShading } from "./SectorPreview";
import {
  cellBox,
  clipArea,
  draggedArea,
  indexOfPoint,
  inside,
  labels,
  playableCell,
  zoneAccess,
  scale,
  selectedArea,
} from "./zones.mjs";

const fills = {
  outside: {
    background:
      "repeating-linear-gradient(135deg,#0d1829b5 0 5px,#1522397a 5px 8px)",
  },
  owner: {
    backgroundColor: "rgba(4,110,118,.86)",
    border: "1px solid #61fff2",
  },
  active: {
    backgroundColor: "rgba(4,148,239,.40)",
    border: "1.5px solid #65d8ff",
  },
  other: {
    backgroundColor: "rgba(116,76,216,.27)",
    border: "1px dashed #e2c7ff",
  },
  blocked: {
    background:
      "repeating-linear-gradient(135deg,#9f251f99 0 5px,#de503691 5px 9px)",
    border: "1px solid #ffd1b2",
  },
  nodeOnly: {
    background:
      "repeating-linear-gradient(45deg,#ffb40075 0 4px,#ffda751c 4px 9px)",
    border: "2px dashed #ffc94d",
  },
  free: {
    backgroundColor: "rgba(28,173,110,.37)",
    border: "1px solid #87f4bd",
  },
};

function point(e) {
  const box = e.currentTarget.getBoundingClientRect();
  const toUnits = (f) => Math.max(0, Math.min(scale, Math.round(f * scale)));
  return {
    x: toUnits((e.clientX - box.left) / box.width),
    y: toUnits((e.clientY - box.top) / box.height),
  };
}

function Boundary({ bounds }) {
  const { x1, y1, x2, y2 } = bounds;
  const strips = x1
    ? [
        { x1: 0, x2: x1, y1: 0, y2: scale },
        { x1: x2, x2: scale, y1: 0, y2: scale },
      ]
    : [
        { x1: 0, x2: scale, y1: 0, y2: y1 },
        { x1: 0, x2: scale, y1: y2, y2: scale },
      ];
  return (
    <div aria-hidden="true" style={{ pointerEvents: "none" }}>
      {strips.map((r, i) => (
        <div
          key={i}
          style={{ position: "absolute", ...fills.outside, ...selectedArea(r) }}
        />
      ))}
      <div
        data-testid="playable-area"
        style={{
          position: "absolute",
          ...selectedArea(bounds),
          boxShadow: "inset 0 0 0 2px #fff4d3, inset 0 0 0 3px #16202c99",
        }}
      />
    </div>
  );
}

function CaptureMarkers({ markers, names }) {
  return (
    <Box
      sx={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        containerType: "inline-size",
        "& .cap-ring": {
          position: "absolute",
          transform: "translate(-50%, -50%)",
          aspectRatio: "1",
          boxSizing: "border-box",
          borderRadius: "50%",
          border: "2px solid #211c13",
          boxShadow: "0 0 0 1px #fff6d8, inset 0 0 0 1px #fff6d8a8",
          background:
            "repeating-linear-gradient(135deg,#251c1380 0 1.5px,#ffe8a72e 1.5px 5px)",
        },
        "& .cap-name": {
          position: "absolute",
          transform: "translateX(-50%)",
          width: "max-content",
          maxWidth: "14%",
          overflowWrap: "anywhere",
          my: "3px",
          px: "3px",
          py: "1px",
          borderRadius: 0.5,
          backgroundColor: "#201d16f2",
          color: "#fff4ce",
          fontSize: "clamp(9px, 1.5cqw, 14px)",
          fontWeight: 650,
          textAlign: "center",
          textWrap: "balance",
          lineHeight: 1.2,
        },
      }}
    >
      {markers.map(({ name, left, top, r, above, label }) => {
        return (
          <div
            key={name}
            data-testid="capture-point"
            role="img"
            aria-label={label}
          >
            <div
              className="cap-ring"
              style={{ left: left + "%", top: top + "%", width: 2 * r + "%" }}
            />
            {names && (
              <span
                className="cap-name"
                style={{
                  left: left + "%",
                  ...(above
                    ? { bottom: 100 - top + r + "%" }
                    : { top: top + r + "%" }),
                }}
              >
                {name}
              </span>
            )}
          </div>
        );
      })}
    </Box>
  );
}

function SpawnMarkers({ map, night }) {
  // The illustrated Khe Sanh map already includes all four HQs.
  if (map.id === "wdev_g") return null;
  return ["allies", "axis"].flatMap((owner) =>
    hqSlots(map, owner, night).map(([x, y], i) => {
      const label = map[owner].toUpperCase() + " HQ " + (i + 1);
      const horizontal = map.orientation === "horizontal";
      return (
        <Box
          key={label}
          data-testid="hq-spawn"
          role="img"
          aria-label={label}
          sx={{
            position: "absolute",
            left: 50 + (100 * x) / map.width_m + "%",
            top: 50 + (100 * y) / map.width_m + "%",
            transform: "translate(-50%, -50%)",
            width: 9,
            height: 9,
            borderRadius: "50%",
            pointerEvents: "none",
            border: "2px solid white",
            bgcolor: owner === "allies" ? "#0862b7" : "#c84c1f",
            boxShadow: "0 0 0 1px #192334,0 1px 5px #0009",
          }}
        >
          <Box
            component="span"
            sx={{
              position: "absolute",
              ...(horizontal
                ? {
                    [x < 0 ? "left" : "right"]: 11,
                    top: "50%",
                    transform: "translateY(-50%)",
                  }
                : {
                    [y < 0 ? "top" : "bottom"]: 11,
                    left: "50%",
                    transform: "translateX(-50%)",
                  }),
              whiteSpace: "nowrap",
              backgroundColor: "#111b2bd9",
              color: "white",
              borderRadius: 0.5,
              px: 0.5,
              fontSize: 10,
              fontWeight: 700,
            }}
          >
            HQ {i + 1}
          </Box>
        </Box>
      );
    })
  );
}

export function MapBadge({ map, labels }) {
  if (!labels.length) return null;
  const vertical = map.orientation === "vertical";
  return (
    <Box
      data-testid="map-presets"
      role="status"
      sx={{
        position: "absolute",
        top: "2%",
        left: "2%",
        display: "flex",
        gap: 0.75,
        alignItems: "center",
        pointerEvents: "none",
        color: "#fff",
        bgcolor: "#102338ed",
        border: "1px solid #9ed5ff9c",
        borderRadius: 1.5,
        py: 0.6,
        px: 1,
        boxShadow: "0 2px 6px #0005",
        fontSize: { xs: 11, sm: 13 },
        fontWeight: 700,
        lineHeight: 1.35,
        maxWidth: vertical ? "16%" : "96%",
        maxHeight: vertical ? "96%" : "16%",
        overflow: "hidden",
        overflowWrap: "anywhere",
        writingMode: vertical ? "vertical-rl" : "horizontal-tb",
      }}
    >
      <LayersOutlined sx={{ fontSize: 17, color: "#87d6ff" }} />
      {labels.join("  ·  ")}
    </Box>
  );
}

function SectorLines({ plan }) {
  return plan.bands.map(({ range, rect }) => (
    <Box
      key={range}
      data-testid="map-sector"
      aria-hidden="true"
      sx={{
        position: "absolute",
        pointerEvents: "none",
        ...selectedArea(rect),
        boxShadow: "inset 0 0 0 1px #fff9",
        ...(plan.horizontal
          ? { borderLeft: "2px solid #122e4ccc" }
          : { borderTop: "2px solid #122e4ccc" }),
      }}
    >
      <Box
        sx={{
          position: "absolute",
          bgcolor: "#16243aec",
          color: "white",
          px: 0.75,
          fontWeight: 700,
          fontSize: { xs: 10, sm: 12 },
          borderRadius: 0.7,
          ...(plan.horizontal
            ? {
                bottom: "calc(100% + 2px)",
                left: "50%",
                transform: "translateX(-50%)",
              }
            : {
                left: "calc(100% + 2px)",
                top: "50%",
                transform: "translateY(-50%)",
              }),
        }}
      >
        {range}
      </Box>
    </Box>
  ));
}

function Overlay({ zone, kind, map }) {
  const p = ((zone.buffer_m || 0) * scale) / map.width_m;
  return [...zone.cells.map(cellBox), ...zone.rectangles].map((r, i) => (
    <div key={i} data-zone-state={kind}>
      {zone.hq && i >= zone.cells.length && p > 0 && (
        <div
          data-testid="hq-buffer"
          style={{
            position: "absolute",
            boxSizing: "border-box",
            pointerEvents: "none",
            ...fills[kind],
            opacity: 0.75,
            borderStyle: "dashed",
            ...selectedArea(
              clipArea(
                {
                  x1: r.x1 - p,
                  y1: r.y1 - p,
                  x2: r.x2 + p,
                  y2: r.y2 + p,
                },
                map.playable
              )
            ),
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          boxSizing: "border-box",
          pointerEvents: "none",
          ...selectedArea(clipArea(r, map.playable)),
          ...fills[kind],
        }}
      />
    </div>
  ));
}

export function MapLegend({
  preview,
  ownHQ,
  nodeOnly,
  caps,
  guns,
  showZones = true,
}) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const keys = !showZones
    ? []
    : preview
    ? [
        "free",
        "blocked",
        ...(nodeOnly ? ["nodeOnly"] : []),
        ...(ownHQ ? ["owner"] : []),
      ]
    : ["active", "other"];
  const items = [...keys, "outside"].map((k) => [
    k,
    k === "outside"
      ? { ...fills[k], backgroundColor: "#c1cbd9", border: "1px solid #8794a2" }
      : fills[k],
  ]);
  if (caps)
    items.push([
      "capLegend",
      { borderRadius: "50%", border: "2px solid currentColor" },
    ]);
  if (guns)
    items.push([
      "artillery",
      {
        transform: "rotate(45deg)",
        bgcolor: "#ffce36",
        width: 10,
        height: 10,
        mx: 0.3,
        border: "1px solid #21180b",
      },
    ]);
  return (
    <Stack
      direction="row"
      data-testid="geofence-legend"
      alignItems="center"
      columnGap={1.8}
      rowGap={0.5}
      flexWrap="wrap"
    >
      <Typography variant="caption" fontWeight={700}>
        {t("legend")}
      </Typography>
      {items.map(([key, style]) => (
        <Stack direction="row" key={key} alignItems="center" gap={0.75}>
          <Box sx={{ width: 14, height: 14, borderRadius: 0.5, ...style }} />
          <Typography variant="caption">{t(key)}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

export default function ZoneMap({
  map,
  plan,
  night,
  showCaps,
  guns,
  showNames,
  zones,
  index,
  tool,
  team,
  score,
  context,
  players = [],
  heat,
  onChange,
  disabled,
}) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState(null);
  const drag = useRef(null);
  const zone = zones[index];
  const preview = tool === "preview";
  const canEdit = Boolean(
    zone &&
      !preview &&
      !disabled &&
      !failed &&
      (tool !== "rect" || zone.rectangles.length < 32)
  );
  const layer = { map, game_mode: "warfare" };
  const { image } = getLiveMapArtwork(layer);
  const markers = useMemo(
    () => (showCaps ? captureMarkers(map, night) : []),
    [map, night, showCaps]
  );
  const cellTitles = useMemo(() => {
    const titles = {};
    for (const { cell, label } of markers) {
      titles[cell] = titles[cell] ? titles[cell] + "\n" + label : label;
    }
    return titles;
  }, [markers]);
  const bounds = map.playable;
  // Fit the 1985 m tactical capture to Vietnam's 2000 m Warfare grid.
  const artworkScale = /^wdev_[a-f]$/.test(map.id) ? 1985 / 2000 : 1;
  const overlays = zones.flatMap((z, i) => {
    if (preview && !score) return [];
    if (!preview)
      return [
        {
          zone: i === index && draft ? draft : z,
          kind: i === index ? "active" : "other",
        },
      ];
    if (z.hq && z.team !== team) return [{ zone: z, kind: "owner" }];
    if (!["both", team].includes(z.team)) return [];
    return [
      {
        zone: z,
        kind: zoneAccess(z, team, score, context),
      },
    ];
  });
  const primary = preview ? "blocked" : "active";
  const secondary = preview ? "free" : "other";
  const kinds = preview
    ? [secondary, "nodeOnly", primary, "owner"]
    : [secondary, primary];

  function paint(e, finish = false) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    const raw = point(e);
    const end = {
      x: Math.max(bounds.x1, Math.min(bounds.x2, raw.x)),
      y: Math.max(bounds.y1, Math.min(bounds.y2, raw.y)),
    };
    let next;
    if (tool === "move") {
      const radius = Math.round((50 * scale) / map.width_m);
      next = {
        ...zone,
        cells: [],
        rectangles: [
          clipArea(
            {
              x1: end.x - radius,
              y1: end.y - radius,
              x2: end.x + radius,
              y2: end.y + radius,
            },
            bounds
          ),
        ],
      };
    } else if (tool === "rect") {
      const r = draggedArea(d.start, end);
      next =
        r.x2 - r.x1 >= 30 && r.y2 - r.y1 >= 30
          ? { ...zone, rectangles: [...zone.rectangles, r] }
          : zone;
    } else {
      // Interpolate across rapid pointer moves so a sweep has no skipped cells.
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(end.x - d.last.x, end.y - d.last.y) / 250)
      );
      for (let n = 1; n <= steps; n++) {
        const cell =
          labels[
            indexOfPoint({
              x: d.last.x + ((end.x - d.last.x) * n) / steps,
              y: d.last.y + ((end.y - d.last.y) * n) / steps,
            })
          ];
        if (!playableCell(cell, bounds)) continue;
        if (d.erase) d.cells.delete(cell);
        else d.cells.add(cell);
      }
      d.last = end;
      next = { ...zone, cells: [...d.cells] };
    }
    if (finish) {
      drag.current = null;
      setDraft(null);
      if (canEdit) onChange(next);
    } else setDraft(next);
  }
  function start(e) {
    if (!canEdit || e.button !== 0 || !e.isPrimary) return;
    const p = point(e);
    if (!inside(p, bounds)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      pointer: e.pointerId,
      start: p,
      last: p,
      cells: new Set(zone.cells),
      erase: zone.cells.includes(labels[indexOfPoint(p)]),
    };
    paint(e);
  }
  function cancel() {
    drag.current = null;
    setDraft(null);
  }
  return (
    <Box
      sx={{
        position: "relative",
        isolation: "isolate",
        aspectRatio: "1/1",
        overflow: "hidden",
        borderRadius: 1.5,
        bgcolor: "action.hover",
        cursor: canEdit ? "crosshair" : "default",
        userSelect: "none",
        touchAction: canEdit ? "none" : "auto",
        "& img": {
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          transform: `scale(${artworkScale})`,
          pointerEvents: "none",
        },
      }}
      data-testid="geofence-map"
      onPointerDown={start}
      onPointerMove={(e) => paint(e)}
      onPointerUp={(e) => paint(e, true)}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
    >
      <img
        alt={map.name}
        src={image}
        draggable={false}
        onError={() => setFailed(true)}
      />
      {failed ? (
        <Typography
          role="alert"
          sx={{
            position: "absolute",
            inset: "46% 0 auto",
            textAlign: "center",
          }}
        >
          {t("missing")}
        </Typography>
      ) : (
        <>
          {plan && <SectorShading plan={plan} team={team} editing={!preview} />}
          {kinds.map((kind) => (
            <div key={kind} aria-hidden="true">
              {overlays
                .filter((o) => o.kind === kind)
                .map((o, i) => (
                  <Overlay key={i} {...o} map={map} />
                ))}
            </div>
          ))}
          <Boundary bounds={bounds} />
          {plan && <SectorLines plan={plan} />}
          {heat &&
            Object.entries(heat).map(([id, count]) => (
              <Box
                key={id}
                data-testid="entry-heat"
                sx={{
                  position: "absolute",
                  ...selectedArea(cellBox(id)),
                  pointerEvents: "none",
                  backgroundColor:
                    "rgba(246,51,7," +
                    (0.15 + (0.65 * count) / Math.max(...Object.values(heat))) +
                    ")",
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 800,
                  color: "white",
                  textShadow: "0 1px 3px #000",
                }}
              >
                {count}
              </Box>
            ))}
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              display: "grid",
              gridTemplateColumns: "repeat(10,1fr)",
              gridTemplateRows: "repeat(10,1fr)",
              "& button": {
                appearance: "none",
                pointerEvents: tool === "grid" ? "auto" : "none",
                font: "600 clamp(9px,0.8vw,12px) system-ui",
                display: "flex",
                alignItems: "flex-start",
                minWidth: 0,
                p: "2px 3px",
                m: 0,
                cursor: "inherit",
                border: "0.5px solid #ffffff66",
                borderRadius: 0,
                background: "transparent",
                color: "#fff",
                textShadow: "0 1px 3px #000,0 0 3px #000",
                '&[data-outside="true"]': {
                  color: "#ffffff66",
                  textShadow: "none",
                  borderColor: "#ffffff24",
                  cursor: "not-allowed",
                },
                "&:focus-visible": {
                  outline: "3px solid white",
                  outlineOffset: -3,
                },
                "&:not(:disabled):hover": { backgroundColor: "#ffffff38" },
              },
            }}
          >
            {labels.map((cell) => (
              <button
                type="button"
                key={cell}
                data-outside={!playableCell(cell, bounds)}
                disabled={
                  !canEdit || tool !== "grid" || !playableCell(cell, bounds)
                }
                aria-label={cell}
                title={cellTitles[cell]}
                aria-pressed={zone?.cells.includes(cell) ?? false}
                onClick={(e) => {
                  if (e.detail === 0)
                    onChange({
                      ...zone,
                      cells: zone.cells.includes(cell)
                        ? zone.cells.filter((c) => c !== cell)
                        : [...zone.cells, cell],
                    });
                }}
              >
                {cell}
              </button>
            ))}
          </Box>
          {showCaps && <CaptureMarkers markers={markers} names={showNames} />}
          <SpawnMarkers map={map} night={night} />
          {guns &&
            Object.entries(guns).flatMap(([owner, points]) =>
              points.map(([x, y], i) => (
                <Box
                  key={owner + i}
                  data-testid="artillery-spawn"
                  role="img"
                  aria-label={
                    map[owner].toUpperCase() +
                    " " +
                    t("artillery") +
                    " " +
                    (i + 1)
                  }
                  sx={{
                    position: "absolute",
                    left: 50 + (x * 100) / map.width_m + "%",
                    top: 50 + (y * 100) / map.width_m + "%",
                    transform: "translate(-50%,-50%) rotate(45deg)",
                    width: 7,
                    height: 7,
                    bgcolor: "#ffce36",
                    border: "1.5px solid #21180b",
                    boxShadow: "0 0 0 1px #fff8",
                    pointerEvents: "none",
                  }}
                />
              ))
            )}
          {players.map((p) => (
            <Box
              key={p.id}
              data-testid="live-player"
              role="img"
              aria-label={p.name}
              title={[p.name, p.zone].filter(Boolean).join(" · ")}
              sx={{
                position: "absolute",
                left: p.x / 100 + "%",
                top: p.y / 100 + "%",
                transform: "translate(-50%,-50%)",
                width: p.zone ? 13 : 9,
                aspectRatio: "1",
                borderRadius: "50%",
                bgcolor: p.zone ? "#de2020" : "#0074b7",
                border: "2px solid white",
                boxShadow: "0 0 0 1px #111, 0 1px 4px #0008",
              }}
            />
          ))}
        </>
      )}
    </Box>
  );
}
