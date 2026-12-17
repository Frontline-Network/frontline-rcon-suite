import { useLayoutEffect, useRef, useState } from "react";
import { Box, IconButton, Stack, Tooltip } from "@mui/material";
import { useTranslation } from "react-i18next";
import Add from "@mui/icons-material/Add";
import Remove from "@mui/icons-material/Remove";
import PanToolOutlined from "@mui/icons-material/PanToolOutlined";
import { MapWithTracks } from "./SectorPreview";

export default function MapViewport({ children, controls, badge, map, plan }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(false);
  const viewport = useRef(null);
  const drag = useRef(null);
  const center = useRef([0.5, 0.5]);
  function resize(value) {
    const v = viewport.current;
    center.current = [
      (v.scrollLeft + v.clientWidth / 2) / v.scrollWidth,
      (v.scrollTop + v.clientHeight / 2) / v.scrollHeight,
    ];
    setZoom(value);
    if (value === 1) setPan(false);
  }
  useLayoutEffect(() => {
    const v = viewport.current;
    v.scrollLeft = center.current[0] * v.scrollWidth - v.clientWidth / 2;
    v.scrollTop = center.current[1] * v.scrollHeight - v.clientHeight / 2;
  }, [zoom]);
  return (
    <Box>
      <Stack
        direction="row"
        alignItems="center"
        flexWrap="wrap"
        justifyContent="space-between"
        gap={0.75}
        mb={1}
      >
        {controls}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="flex-end"
          gap={0.5}
        >
          <Tooltip title={t("pan")}>
            <span>
              <IconButton
                size="small"
                disabled={zoom === 1}
                aria-label={t("pan")}
                aria-pressed={pan}
                color={pan ? "primary" : "default"}
                onClick={() => setPan(!pan)}
              >
                <PanToolOutlined fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <IconButton
            size="small"
            aria-label={t("out")}
            disabled={zoom === 1}
            onClick={() => resize(zoom - 0.5)}
          >
            <Remove fontSize="small" />
          </IconButton>
          <Box
            component="button"
            type="button"
            aria-label={t("resetZoom")}
            onClick={() => resize(1)}
            sx={{
              font: "inherit",
              fontSize: 12,
              cursor: "pointer",
              color: "inherit",
              background: "none",
              border: 0,
              minWidth: 48,
            }}
          >
            {zoom * 100}%
          </Box>
          <IconButton
            size="small"
            aria-label={t("in")}
            disabled={zoom >= 4}
            onClick={() => resize(zoom + 0.5)}
          >
            <Add fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>
      <MapWithTracks plan={plan} map={map} viewport={viewport}>
        <Box
          ref={viewport}
          data-testid="map-viewport"
          sx={{
            aspectRatio: "1",
            overflow: zoom > 1 ? "auto" : "hidden",
            borderRadius: 1.5,
            position: "relative",
          }}
        >
          <Box sx={{ width: zoom * 100 + "%", position: "relative" }}>
            {children}
            {pan && (
              <Box
                sx={{
                  position: "absolute",
                  inset: 0,
                  touchAction: "none",
                  cursor: "grab",
                  "&:active": { cursor: "grabbing" },
                }}
                onPointerDown={(e) => {
                  if (!e.isPrimary || e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = {
                    id: e.pointerId,
                    x: e.clientX + viewport.current.scrollLeft,
                    y: e.clientY + viewport.current.scrollTop,
                  };
                }}
                onPointerMove={(e) => {
                  if (drag.current?.id !== e.pointerId) return;
                  viewport.current.scrollLeft = drag.current.x - e.clientX;
                  viewport.current.scrollTop = drag.current.y - e.clientY;
                }}
                onLostPointerCapture={() => (drag.current = null)}
              />
            )}
          </Box>
        </Box>
        {badge}
      </MapWithTracks>
    </Box>
  );
}
