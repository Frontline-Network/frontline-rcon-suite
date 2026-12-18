import { useId } from "react";
import { useTheme } from "@mui/material";
import { getThemeTeamColor } from "@/themes/teamColors";
import {
  cellBox,
  labels,
  playableCell,
} from "../../settings/maps/geofences/zones.mjs";
import { sectorColors } from "../../settings/maps/geofences/sectors.mjs";

const rect = ({ x1, y1, x2, y2 }, pad = 0) => ({
  x: (x1 - pad) / 10,
  y: (y1 - pad) / 10,
  width: (x2 - x1 + 2 * pad) / 10,
  height: (y2 - y1 + 2 * pad) / 10,
});
function HQOutline({ area, dashed, pad }) {
  const { x, y, width, height } = rect(area);
  return (
    <path
      d={`M${x} ${y}h${width}v${height}h${-width}Z`}
      fill="none"
      stroke="#14212b"
      strokeOpacity=".8"
      strokeWidth={4 * pad}
      strokeDasharray={dashed ? "5 4" : undefined}
    />
  );
}
const sides = ["allies", "axis"];
export default function RoundOverlay({
  board: b,
  zoom,
  detail,
  unitsPerPixel,
}) {
  const theme = useTheme();
  const id = useId().replaceAll(":", "");
  const color = (side) => (side ? getThemeTeamColor(theme, side) : "#f5ce66");
  const { layers, map } = b;
  const h = map.orientation === "horizontal";
  const bounds = rect(map.playable);
  const halo = {
    fill: "#fff",
    stroke: "#111923",
    strokeWidth: 4,
    paintOrder: "stroke",
    fontWeight: 800,
    fontSize: 15,
    textAnchor: "middle",
  };
  const heat = b.data?.[layers.heat] || {};
  const max = Math.max(1, ...Object.values(heat));
  const pad = 1 / Math.sqrt(zoom);
  const gridFont = Math.min(
    24,
    Math.max(10, Math.min(13, 16 / unitsPerPixel)) * unitsPerPixel
  );
  return (
    <g pointerEvents="none" data-testid="round-overlay">
      <defs>
        <pattern
          id={id + "outside"}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform={`rotate(35) scale(${unitsPerPixel})`}
        >
          <rect width="8" height="8" fill="#152239" opacity=".48" />
          <path d="M2.5 0V8" stroke="#0d1829" strokeWidth="5" opacity=".47" />
        </pattern>
        <pattern
          id={id + "ring"}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform={`rotate(35) scale(${unitsPerPixel})`}
        >
          <rect width="5" height="5" fill="#ffe8a7" opacity=".14" />
          <path d="M1 0V5" stroke="#251c13" strokeWidth="1.25" opacity=".47" />
        </pattern>
        <clipPath id={id + "clip"}>
          <rect {...bounds} />
        </clipPath>
        <pattern
          id={id + "blocked"}
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(35)"
        >
          <rect width="14" height="14" fill="#41516a" opacity=".1" />
          <path d="M0 0 V14" stroke="#b3becf" opacity=".6" strokeWidth="5" />
        </pattern>
      </defs>
      {!b.small && (
        <path
          d={`M0 0H1000V1000H0Z M${bounds.x} ${bounds.y}h${bounds.width}v${bounds.height}h-${bounds.width}Z`}
          fill={"url(#" + id + "outside)"}
          fillRule="evenodd"
          data-testid="outside-playable"
        />
      )}
      <g clipPath={b.small ? undefined : "url(#" + id + "clip)"}>
        {layers.zones &&
          b.plan?.bands.map(({ range, access, rect: sector }) => (
            <rect
              key={range}
              data-testid="live-sector-fill"
              data-range={range}
              data-access={access}
              {...rect(sector)}
              fill={sectorColors[access]}
              fillOpacity=".25"
            />
          ))}
        {layers.zones &&
          b.shapes.map(({ rect: area, name, buffer, hqOwner }, i) => (
            <g key={i} data-testid="live-restriction" data-hq-owner={hqOwner}>
              {buffer > 0 && (
                <rect
                  {...rect(area, buffer)}
                  fill={color(hqOwner)}
                  fillOpacity=".14"
                  stroke={color(hqOwner)}
                  strokeWidth={2 * pad}
                  strokeDasharray="5 3"
                />
              )}
              {hqOwner && <HQOutline area={area} pad={pad} />}
              <rect
                {...rect(area)}
                fill={hqOwner ? color(hqOwner) : name ? "#ff8b29" : "url(#" + id + "blocked)"}
                fillOpacity={name ? 0.28 : 1}
                stroke={hqOwner ? color(hqOwner) : "#ffc37b"}
                strokeWidth={2 * pad}
              />
            </g>
          ))}
        {layers.zones && b.hqProtection
          .filter(({ status }) => status !== "hqProtected")
          .map(({ zone, owner, status }) => (
            <g key={zone.name} data-testid="inactive-hq" data-hq-owner={owner}>
              <title>{zone.name} · {b.t[status]}</title>
              {zone.rectangles.map((area, i) => (
                <g key={i}>
                  <HQOutline area={area} pad={pad} dashed />
                  <rect
                    {...rect(area)}
                    fill="none"
                    stroke={color(owner)}
                    strokeWidth={2 * pad}
                    strokeDasharray="5 4"
                  />
                  <text
                    {...halo}
                    fontSize={11 * unitsPerPixel}
                    strokeWidth={3 * unitsPerPixel}
                    x={Math.max(58 * unitsPerPixel, Math.min(1000 - 58 * unitsPerPixel, (area.x1 + area.x2) / 20))}
                    y={area.y1 < 5000 ? area.y2 / 10 + 13 * unitsPerPixel : area.y1 / 10 - 6 * unitsPerPixel}
                  >
                    {b.t[status]}
                  </text>
                </g>
              ))}
            </g>
          ))}
        {Object.entries(heat)
          .filter(([cell]) => /^[A-J](10|[1-9])$/.test(cell))
          .map(([cell, value]) => {
            const area = rect(cellBox(cell));
            return (
              <g key={cell} data-testid="daily-heat">
                <rect
                  {...area}
                  fill="#ff5825"
                  opacity={0.17 + (0.52 * value) / max}
                />
                <text x={area.x + 76} y={area.y + 23} {...halo}>
                  {value}
                </text>
              </g>
            );
          })}
      </g>
      {!b.small && layers.grid && (
        <g
          data-testid="live-map-grid"
          aria-hidden="true"
          fontSize={gridFont}
          fontWeight="600"
          fill="#fff"
        >
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              d={`M${(i + 1) * 100} 0v1000 M0 ${(i + 1) * 100}h1000`}
              stroke="#fff"
              strokeOpacity=".4"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {labels.map((cell) => {
            const { x, y } = rect(cellBox(cell));
            const inside = playableCell(cell, map.playable);
            return (
              <text
                key={cell}
                x={x + 4 * unitsPerPixel}
                y={y + gridFont + 2 * unitsPerPixel}
                data-cell={cell}
                opacity={inside ? 0.96 : 0.36}
                paintOrder="stroke"
                stroke={inside ? "#151719bb" : "none"}
                strokeWidth={1.85 * unitsPerPixel}
                strokeLinejoin="round"
              >
                {cell}
              </text>
            );
          })}
        </g>
      )}
      {!b.small && (
        <g fill="none" data-testid="playable-area">
          <rect
            {...bounds}
            stroke="#16202c"
            strokeOpacity=".7"
            strokeWidth="4"
            vectorEffect="non-scaling-stroke"
          />
          <rect
            {...bounds}
            stroke="#fff4d3"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      )}
      {layers.boundaries && b.sectors.length > 0 && (
        <g data-testid="sector-boundaries" fill="none" aria-hidden="true">
          {b.sectors.slice(1).map(({ range, rect: sector }) => {
            const { x, y, width, height } = rect(sector);
            const d = h ? `M${x} ${y}v${height}` : `M${x} ${y}h${width}`;
            return (
              <g key={range} data-range={range} data-testid="sector-boundary">
                <path
                  d={d}
                  stroke="#fff"
                  strokeOpacity=".7"
                  strokeWidth="3.5"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={d}
                  stroke="#122e4c"
                  strokeOpacity=".82"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </g>
      )}
      {b.caps.map(({ range, point, group }) => {
        return (
          <g key={range}>
            {layers.candidates &&
              !point &&
              group.map((p) => (
                <circle
                  key={p.name}
                  data-testid="possible-cap"
                  cx={p.left * 10}
                  cy={p.top * 10}
                  r={p.r * 10}
                  fill="none"
                  stroke="#fef8de"
                  strokeWidth={2.5 * pad}
                  strokeDasharray="7 5"
                />
              ))}
            {layers.cap && point && (
              <g
                data-testid="round-cap"
                role="img"
                aria-label={point.label}
                pointerEvents="visiblePainted"
                transform={`translate(${point.left * 10} ${point.top * 10})`}
              >
                <title>{point.label}</title>
                <circle
                  r={point.r * 10}
                  stroke="#fff6d8"
                  strokeOpacity=".85"
                  strokeWidth="3.25"
                  vectorEffect="non-scaling-stroke"
                  fill={"url(#" + id + "ring)"}
                />
                <circle
                  r={point.r * 10}
                  stroke="#211c13"
                  strokeWidth="1.6"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
                {layers.capNames && (
                  <text
                    {...halo}
                    fontSize={Math.min(14 * detail, 12 * unitsPerPixel)}
                    stroke="#201d16ed"
                    fill="#fff4ce"
                    strokeLinejoin="round"
                    fontWeight="650"
                    strokeWidth={5 * unitsPerPixel}
                    x={Math.max(
                      bounds.x - point.left * 10 + 83 * detail,
                      Math.min(
                        bounds.x + bounds.width - 83 * detail - point.left * 10,
                        0
                      )
                    )}
                    y={
                      (point.above ? -1 : 1) *
                      (point.r * 10 + 14 * unitsPerPixel)
                    }
                  >
                    {point.name}
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}
      {layers.hq &&
        b.hqs.map((p) => (
          <g
            key={p.team + p.slot}
            transform={`translate(${p.x} ${p.y}) scale(${unitsPerPixel})`}
            data-testid="round-hq"
            role="img"
            aria-label={`${map[p.team].toUpperCase()} HQ ${p.slot}`}
          >
            <circle r="5" fill="#192334" />
            <circle
              r="3.5"
              fill={color(p.team)}
              stroke="white"
              strokeWidth="1.5"
            />
            {/* Khe Sanh already labels its four HQs on the artwork. */}
            {map.id !== "wdev_g" && (
              <g
                transform={
                  h
                    ? `translate(${p.x < 500 ? 24 : -24} 0)`
                    : `translate(0 ${p.y < 500 ? 14 : -14})`
                }
              >
                <rect
                  x="-16"
                  y="-7"
                  width="32"
                  height="14"
                  rx="2"
                  fill="#111b2bd9"
                />
                <text
                  y="3.5"
                  fill="white"
                  fontSize="10"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  HQ {p.slot}
                </text>
              </g>
            )}
          </g>
        ))}
      {layers.guns &&
        b.guns &&
        sides.flatMap((side) =>
          (b.guns[side] || []).map(([x, y], i) => (
            <g
              key={side + i}
              transform={`translate(${500 + (x * 1000) / map.width_m} ${
                500 + (y * 1000) / map.width_m
              }) scale(${pad})`}
            >
              <circle
                r="5"
                fill="#0d1722"
                stroke={color(side)}
                strokeWidth="2"
              />
              <path d="M-4 4L9 -9" stroke="#f6eee0" strokeWidth="2" />
            </g>
          ))
        )}
    </g>
  );
}
