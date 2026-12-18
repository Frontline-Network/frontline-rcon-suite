import { useId } from "react";
import { useTheme } from "@mui/material";
import { getThemeTeamColor } from "@/themes/teamColors";
import { cellBox } from "../../settings/maps/geofences/zones.mjs";
import { sectorCounts } from "./battlefield.mjs";

const rect = ({ x1, y1, x2, y2 }, pad = 0) => ({
  x: (x1 - pad) / 10,
  y: (y1 - pad) / 10,
  width: (x2 - x1 + 2 * pad) / 10,
  height: (y2 - y1 + 2 * pad) / 10,
});
const sides = ["allies", "axis"];
export default function RoundOverlay({ board: b, zoom, players, detail }) {
  const theme = useTheme();
  const id = useId().replaceAll(":", "");
  const color = (side) => (side ? getThemeTeamColor(theme, side) : "#f5ce66");
  const { layers, map } = b;
  const h = map.orientation === "horizontal";
  const bounds = rect(map.playable);
  const counts = players && sectorCounts(players, b.caps);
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
  return (
    <g pointerEvents="none" data-testid="round-overlay">
      <defs>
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
          <rect width="14" height="14" fill="#281612" opacity=".16" />
          <path d="M0 0 V14" stroke="#fdad68" opacity=".67" strokeWidth="4" />
        </pattern>
      </defs>
      {!b.small && (
        <path
          d={`M0 0H1000V1000H0Z M${bounds.x} ${bounds.y}h${bounds.width}v${bounds.height}h-${bounds.width}Z`}
          fill="#060d17"
          fillRule="evenodd"
          opacity=".62"
        />
      )}
      <g clipPath={b.small ? undefined : "url(#" + id + "clip)"}>
        {layers.zones &&
          b.shapes.map(({ rect: area, name, buffer }, i) => (
            <g key={i} data-testid="live-restriction">
              {buffer > 0 && (
                <rect
                  {...rect(area, buffer)}
                  fill="#ffb02e"
                  fillOpacity=".28"
                  stroke="#ffb02e"
                  strokeWidth={2 * pad}
                  strokeDasharray="5 3"
                />
              )}
              <rect
                {...rect(area)}
                fill={name ? "#ff8b29" : "url(#" + id + "blocked)"}
                fillOpacity={name ? 0.38 : 1}
                stroke="#ffc37b"
                strokeWidth={2 * pad}
              />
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
      {b.caps.map(({ range, owner, point, group }, i) => {
        const x = h ? i * 200 + 100 : bounds.x - 30;
        const y = h ? bounds.y - 25 : i * 200 + 100;
        const paint = color(owner);
        const count = counts?.[i];
        const label =
          count &&
          `${b.t.plotted} ${range} · ${sides
            .map((side) => b.map[side].toUpperCase() + " " + count[side])
            .join(" · ")}`;
        const textSize = h ? 16 * detail : Math.min(19, 16 * detail);
        return (
          <g key={range}>
            <g transform={`translate(${x} ${y})`}>
              <rect
                x={h ? -100 : -30}
                y={h ? -25 : -100}
                width={h ? 200 : 60}
                height={h ? 50 : 200}
                fill="#10151c"
                opacity=".94"
              />
              <rect
                x={h ? -98 : 24}
                y={h ? 19 : -98}
                width={h ? 196 : 6}
                height={h ? 6 : 196}
                fill={paint}
              />
              <text
                y={textSize * 0.3}
                {...halo}
                fontSize={textSize}
                fill="#f3f5fa"
              >
                {range}
              </text>
            </g>
            {count && (
              <g
                transform={`translate(${h ? x : bounds.x + bounds.width + 30} ${
                  h ? bounds.y + bounds.height + 25 : y
                })`}
                data-testid="sector-players"
                role="img"
                aria-label={label}
                pointerEvents="all"
              >
                <title>{label}</title>
                <rect
                  x={h ? -100 : -30}
                  y={h ? -25 : -100}
                  width={h ? 200 : 60}
                  height={h ? 50 : 200}
                  fill="#10151c"
                  opacity=".94"
                />
                <path
                  d={h ? "M-100 -15v30" : "M-19 -100h38"}
                  stroke="#fff"
                  opacity={i === 0 ? 0 : 0.25}
                />
                {sides.map((side, j) => (
                  <g
                    key={side}
                    transform={`translate(${h ? (j ? 1 : -1) * 43 : 0} ${
                      h ? 0 : j ? 22 : -22
                    })`}
                  >
                    {j === 0 ? (
                      <circle
                        cx={h ? -22 : -16}
                        r={h ? 8 : 6}
                        fill={color(side)}
                      />
                    ) : (
                      <path
                        d={h ? "M-22 -9l9 9-9 9-9-9Z" : "M-16 -7l7 7-7 7-7-7Z"}
                        fill={color(side)}
                      />
                    )}
                    <text
                      {...halo}
                      x="8"
                      y={textSize * 0.35}
                      fontSize={textSize}
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {count[side]}
                    </text>
                  </g>
                ))}
              </g>
            )}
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
                transform={`translate(${point.left * 10} ${point.top * 10})`}
              >
                <circle
                  r={point.r * 10}
                  stroke="#0c1018"
                  strokeWidth={5 * pad}
                  fill={paint}
                  fillOpacity=".19"
                />
                <circle
                  r={point.r * 10}
                  stroke={paint}
                  strokeWidth={3 * pad}
                  fill="none"
                />
                <path
                  d="M0 -7L7 0L0 7L-7 0Z"
                  fill={paint}
                  stroke="#111923"
                  strokeWidth="2"
                />
                <text
                  {...halo}
                  fontSize={15 * pad * detail}
                  x={Math.max(
                    bounds.x - point.left * 10 + 83 * detail,
                    Math.min(
                      bounds.x + bounds.width - 83 * detail - point.left * 10,
                      0
                    )
                  )}
                  y={
                    (point.above ? -1 : 1) * (point.r * 10 + 15 * pad * detail)
                  }
                >
                  {point.name}
                </text>
              </g>
            )}
          </g>
        );
      })}
      {layers.hq &&
        b.hqs.map((p) => (
          <g
            key={p.team + p.slot}
            transform={`translate(${p.x} ${p.y}) scale(${pad})`}
            data-testid="round-hq"
          >
            <path
              d="M0 -14 L13 -7 V8 L0 15 L-13 8 V-7Z"
              fill="#0d1722"
              stroke={color(p.team)}
              strokeWidth="3"
            />
            <text {...halo} y="5" fontSize="14" fill={color(p.team)}>
              {p.slot}
            </text>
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
