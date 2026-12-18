import { useLayoutEffect, useRef } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { getLiveMapArtwork } from "@/utils/map-images.mjs";
import { hqSlots } from "./headquarters.mjs";
import { captureMarkers } from "./capture-markers.mjs";
import { selectedArea } from "./zones.mjs";

const sides = ["allies", "axis"];
const colors = { allies: "#1969b0", axis: "#a54315", both: "#08774f" };
const hatch =
  "repeating-linear-gradient(135deg,#41516a25 0 5px,#9ca8bd9c 5px 8px)";
const line = {
  direction: "row",
  alignItems: "center",
  flexWrap: "wrap",
  columnGap: 1.5,
  rowGap: 0.5,
};

function accessName(t, map, key) {
  return key === "both"
    ? t("both")
    : t("sectorOnlyTeam", { team: map[key].toUpperCase() });
}

function Control({ plan, map }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  if (!plan.control.length) return null;
  return (
    <Typography
      data-testid="sector-ownership"
      variant="caption"
      color="text.secondary"
    >
      <strong>{t("sectorControl")}</strong> ·{" "}
      {plan.control
        .map(
          ({ side, range }) =>
            range + " " + (side ? map[side].toUpperCase() : t("neutral"))
        )
        .join(" · ")}
    </Typography>
  );
}

export function SectorKey({ map }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  return ["allies", "both", "axis"].map((key) => (
    <Stack direction="row" gap={0.6} key={key} alignItems="center">
      <Box
        sx={{ width: 12, height: 12, bgcolor: colors[key], borderRadius: 0.5 }}
      />
      <Typography variant="caption">{accessName(t, map, key)}</Typography>
    </Stack>
  ));
}

// Both maps and the two access bars consume the same five physical bands.
export function SectorShading({ plan, team, editing = false }) {
  return plan.bands.map(({ range, rect, access }, i) => {
    const locked = !!team && access !== "both" && access !== team;
    return (
      <Box
        key={range}
        data-testid="sector-band"
        data-access={access}
        data-locked={locked}
        sx={{
          position: "absolute",
          pointerEvents: "none",
          ...(team
            ? selectedArea(rect)
            : plan.horizontal
            ? { left: i * 20 + "%", top: 0, width: "20%", height: "100%" }
            : { top: i * 20 + "%", left: 0, height: "20%", width: "100%" }),
          bgcolor: colors[access] + (editing ? "36" : team ? "64" : "77"),
          backgroundImage: locked && !editing ? hatch : "none",
          ...(plan.horizontal
            ? { borderLeft: i ? "2px solid #fff9" : 0 }
            : { borderTop: i ? "2px solid #fff9" : 0 }),
        }}
      />
    );
  });
}

function AccessTracks({ plan, map }) {
  const vertical = !plan.horizontal;
  return (
    <Stack
      direction={vertical ? "row" : "column"}
      gap={0.65}
      sx={{ height: vertical ? "100%" : "auto" }}
    >
      {sides.map((side) => {
        const { start, end, range } = plan[side];
        const offset = start * 20 + "%";
        const length = (end - start) * 20 + "%";
        return (
          <Box
            key={side}
            sx={{
              position: "relative",
              background: hatch,
              borderRadius: 1,
              overflow: "hidden",
              ...(vertical ? { flex: 1, minWidth: 0 } : { height: 28 }),
            }}
          >
            {plan.bands.map(({ access, range }, i) => {
              const allowed = access === side || access === "both";
              return (
                <Box
                  key={range}
                  aria-hidden="true"
                  data-testid={"access-" + side}
                  data-access={allowed ? access : "blocked"}
                  sx={{
                    position: "absolute",
                    boxSizing: "border-box",
                    ...(vertical
                      ? {
                          left: 0,
                          width: "100%",
                          top: i * 20 + "%",
                          height: "20%",
                          borderTop: i ? "1px solid #ffffff55" : 0,
                        }
                      : {
                          top: 0,
                          height: "100%",
                          left: i * 20 + "%",
                          width: "20%",
                          borderLeft: i ? "1px solid #ffffff55" : 0,
                        }),
                    bgcolor: allowed ? colors[access] : "transparent",
                  }}
                />
              );
            })}
            <Box
              data-testid={"sector-" + side}
              sx={{
                position: "absolute",
                display: "grid",
                placeItems: "center",
                whiteSpace: "nowrap",
                ...(vertical
                  ? {
                      top: offset,
                      height: length,
                      width: "100%",
                      writingMode: "vertical-rl",
                    }
                  : { left: offset, width: length, height: "100%" }),
                color: "white",
                textShadow: "0 1px 3px #000b",
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              {map[side].toUpperCase()} · {range}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}

// Keep the tracks outside the pannable map. Follow its rendered height and
// vertical scroll offset so the five boundaries remain aligned at any zoom.
export function MapWithTracks({
  map,
  plan,
  viewport,
  compact = false,
  children,
}) {
  const vertical = plan && !plan.horizontal;
  const tracks = useRef(null);
  useLayoutEffect(() => {
    const view = viewport?.current,
      rail = tracks.current;
    if (!vertical || !view || !rail) return;
    const content = view.firstElementChild;
    function sync() {
      rail.style.transform = "translateY(-" + view.scrollTop + "px)";
    }
    const observer = new ResizeObserver(() => {
      rail.style.height = content.getBoundingClientRect().height + "px";
      rail.parentElement.style.maxHeight = view.clientHeight + "px";
      sync();
    });
    observer.observe(content);
    view.addEventListener("scroll", sync, { passive: true });
    return () => {
      observer.disconnect();
      view.removeEventListener("scroll", sync);
    };
  }, [vertical, viewport]);
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: vertical
          ? "minmax(0,1fr) clamp(48px, 10vw, 64px)"
          : "minmax(0,1fr)",
        gap: 1,
        width: "100%",
        maxWidth: compact && vertical ? 322 : "100%",
        alignSelf: "center",
      }}
    >
      <Box sx={{ position: "relative", minWidth: 0 }}>{children}</Box>
      {vertical && (
        <Box
          sx={{
            position: "relative",
            overflow: "hidden",
            alignSelf: "stretch",
          }}
          data-testid="vertical-access"
        >
          <Box
            ref={tracks}
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
            }}
          >
            <AccessTracks plan={plan} map={map} />
          </Box>
        </Box>
      )}
    </Box>
  );
}

export function AccessBands({ plan, map, compact = false }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  if (!plan) return null;
  return (
    <Stack gap={0.65} data-testid="sector-access" aria-live="polite">
      {!compact && (
        <Stack {...line}>
          <SectorKey map={map} />
          <Control map={map} plan={plan} />
        </Stack>
      )}
      <Stack {...line} justifyContent="space-between">
        <Typography variant="caption" fontWeight={700}>
          {t("sectorAccess")} ·{" "}
          {plan.horizontal ? t("westEast") : t("northSouth")}
        </Typography>
        <Stack direction="row" gap={0.6} alignItems="center">
          <Box
            sx={{ width: 18, height: 12, background: hatch, borderRadius: 0.5 }}
          />
          <Typography variant="caption">{t("blocked")}</Typography>
        </Stack>
      </Stack>
      {plan.horizontal && <AccessTracks plan={plan} map={map} />}
      <Typography variant="caption" fontWeight={700} align="center">
        {t("sharedSector", { range: plan.shared })}
      </Typography>
    </Stack>
  );
}

// Crop only the unused margins. All positions use the same frame as the editor.
export function SectorField({ map, plan, night, title }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const { image } = getLiveMapArtwork({ map, game_mode: "warfare" });
  const { x1, y1, x2, y2 } = map.playable;
  const w = x2 - x1,
    h = y2 - y1;
  const position = (x, y) => ({
    left: (100 * (x - x1)) / w + "%",
    top: (100 * (y - y1)) / h + "%",
  });
  const fit = /^wdev_[a-f]$/.test(map.id) ? 1985 / 2000 : 1;
  const description = plan.bands
    .map((b) => b.range + " " + accessName(t, map, b.access))
    .join(", ");
  return (
    <Stack gap={0.8}>
      <Stack {...line} data-testid="sector-legend">
        <Typography variant="caption" fontWeight={700}>
          {t("legend")}
        </Typography>
        <SectorKey map={map} />
        {["caps", "hq"].map((key) => (
          <Stack direction="row" gap={0.6} key={key} alignItems="center">
            <Box
              sx={{
                height: 11,
                width: 11,
                borderRadius: key === "caps" ? "50%" : 0.5,
                border: "2px solid currentColor",
                transform: key === "hq" ? "rotate(45deg)" : undefined,
              }}
            />
            <Typography variant="caption">
              {key === "caps" ? t("capLegend") : "HQ"}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <MapWithTracks plan={plan} map={map} compact>
        <Box
          role="img"
          aria-label={description}
          data-testid="sector-map"
          sx={{
            position: "relative",
            alignSelf: "center",
            width: "100%",
            aspectRatio: w + "/" + h,
            overflow: "hidden",
            borderRadius: 1.5,
            bgcolor: "action.hover",
            isolation: "isolate",
          }}
        >
          <Box
            component="img"
            alt=""
            src={image}
            sx={{
              position: "absolute",
              ...position(0, 0),
              width: 1000000 / w + "%",
              height: 1000000 / h + "%",
              maxWidth: "none",
              transform: "scale(" + fit + ")",
            }}
          />
          <SectorShading plan={plan} />
          {captureMarkers(map, night).map((m) => (
            <Box
              key={m.name}
              title={m.name}
              sx={{
                position: "absolute",
                ...position(m.left * 100, m.top * 100),
                transform: "translate(-50%, -50%)",
                width: (2 * m.r * 10000) / w + "%",
                aspectRatio: "1",
                border: "1.5px solid #1b2533",
                boxShadow: "0 0 0 1px #fffd",
                borderRadius: "50%",
                bgcolor: "#ffffff42",
              }}
            />
          ))}
          {sides.flatMap((owner) =>
            hqSlots(map, owner, night).map(([x, y], i) => (
              <Box
                key={owner + i}
                sx={{
                  position: "absolute",
                  ...position(
                    5000 + (x * 10000) / map.width_m,
                    5000 + (y * 10000) / map.width_m
                  ),
                  width: 9,
                  height: 9,
                  transform: "translate(-50%,-50%) rotate(45deg)",
                  bgcolor: colors[owner],
                  border: "1.5px solid white",
                }}
              />
            ))
          )}
          {plan.bands.map(({ access, range }, i) => (
            <Box
              key={range}
              sx={{
                position: "absolute",
                ...(plan.horizontal
                  ? {
                      left: i * 20 + 10 + "%",
                      top: 5,
                      transform: "translateX(-50%)",
                    }
                  : {
                      left: 4,
                      top: i * 20 + 10 + "%",
                      transform: "translateY(-50%)",
                    }),
                backgroundColor: colors[access],
                borderRadius: 1,
                px: 0.65,
                py: 0.3,
                color: "white",
                textAlign: "center",
                lineHeight: 1.25,
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              {range}
              <br />
              {access === "both" ? t("sectorBoth") : map[access].toUpperCase()}
            </Box>
          ))}
          {title && (
            <Box
              sx={{
                position: "absolute",
                bottom: 3,
                left: "50%",
                transform: "translateX(-50%)",
                fontSize: 11,
                fontWeight: 700,
                color: "#fff",
                bgcolor: "#102338ed",
                borderRadius: 1,
                px: 1,
                py: 0.3,
                whiteSpace: "nowrap",
              }}
            >
              {title}
            </Box>
          )}
        </Box>
      </MapWithTracks>
      <AccessBands plan={plan} map={map} compact />
      <Control plan={plan} map={map} />
    </Stack>
  );
}
