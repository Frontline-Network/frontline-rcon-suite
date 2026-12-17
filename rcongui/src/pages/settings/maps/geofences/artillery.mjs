import { clipArea, inside, newZone, opposite, scale } from "./zones.mjs";

// HLL Steam 27246443. BP_*Artillery_Spawner_C roots in the Warfare levels,
// in metres relative to the map centre. Side follows the physical starting
// side, not the blueprint name (some maps override ArtilleryClass).
const positions = {
  elsenbornridge: {
    allies: [
      [19.73, -913.07],
      [28.64, -910.26],
      [35.38, -913.95],
    ],
    axis: [
      [-79.95, 940.08],
      [-63.99, 932.62],
      [-48.67, 941.31],
    ],
  },
  junobeach: {
    allies: [
      [-524.41, -931.1],
      [-515.55, -930.38],
      [-508.86, -929.77],
      [61.46, -917.58],
      [75.14, -905.34],
      [92.29, -913.03],
      [443.37, -904.79],
      [448.7, -900.81],
      [453.48, -900.79],
    ],
    axis: [
      [-502.63, 967.54],
      [-488.46, 974.94],
      [-480.64, 958.03],
      [-80.19, 924.12],
      [-63.99, 933.28],
      [-48.04, 926.67],
      [543.31, 977.47],
      [559.51, 986.64],
      [575.46, 978.98],
    ],
  },
  mortain: {
    allies: [
      [-885.51, -87.81],
      [-884.02, -77.84],
      [-883.16, -64.95],
    ],
    axis: [
      [903.47, -53.73],
      [901.7, -40.75],
      [903.34, -26.16],
    ],
  },
  purpleheartlane: {
    allies: [
      [-12.91, -916.84],
      [13.51, -928.49],
      [14.71, -902.91],
    ],
    axis: [
      [7.13, 902.99],
      [15.02, 924.41],
      [17.19, 901.35],
    ],
  },
  remagen: {
    allies: [
      [-44.47, 889.73],
      [-35.68, 890.12],
      [-26.8, 889.73],
    ],
    axis: [
      [142.95, -942.34],
      [163.94, -941.98],
      [179.37, -939.62],
    ],
  },
  lakebalaton: {
    allies: [
      [-430, 996.16],
      [-422.5, 996.16],
      [-413.5, 995.65],
      [38.45, 993.6],
      [48.15, 996.9],
      [58.05, 994.4],
      [353.5, 992.75],
      [361.01, 992.75],
      [370, 992.75],
    ],
    axis: [
      [-441.73, -961.21],
      [-436.19, -963.35],
      [-430.89, -962.85],
      [-24.26, -988.8],
      [-13.57, -990.62],
      [-5.88, -992.85],
      [396.25, -975.19],
      [405.25, -974.82],
      [415.25, -976],
    ],
  },
  tobruk: {
    allies: [
      [931.27, -76.9],
      [926.4, -59.26],
      [930.46, -15.97],
    ],
    axis: [
      [-924.24, 51.53],
      [-932.82, 59.83],
      [-923.38, 75.36],
    ],
  },
  smolensk: {
    allies: [
      [953.76, -476.8],
      [983, -35.25],
      [983, -20],
      [983, -6.7],
      [981.11, 458.68],
    ],
    axis: [
      [-986.13, -407.09],
      [-988, -26.95],
      [-988, -5.7],
      [-988, 15.05],
      [-986.97, 299.08],
    ],
  },
  stalingrad: {
    allies: [
      [781.18, 30.59],
      [783.67, 42.99],
      [781.1, 55.55],
    ],
    axis: [
      [-939.16, 25.79],
      [-933.98, 38.05],
      [-932.52, 59.37],
    ],
  },
  stalingradNight: {
    allies: [
      [781.18, 30.59],
      [783.5, 42.98],
      [781.1, 55.55],
    ],
    axis: [
      [-939.16, 25.79],
      [-933.72, 38.05],
      [-932.5, 59.37],
    ],
  },
  carentan: {
    allies: [
      [-972.52, -60.96],
      [-972.53, -52.62],
      [-972.54, -43.66],
    ],
    axis: [
      [968.9, -12.34],
      [968.9, -3.45],
      [968.9, 5.14],
    ],
  },
  driel: {
    allies: [
      [-85.63, 877.35],
      [-62.64, 874.08],
      [-46.61, 869.63],
    ],
    axis: [
      [-160.82, -843.61],
      [-145.99, -843.17],
      [-127.6, -843.97],
    ],
  },
  elalamein: {
    allies: [
      [895.87, -133.5],
      [907.12, -97.42],
      [915.93, -69.99],
    ],
    axis: [
      [-941.09, -97.6],
      [-909.21, -61.83],
      [-919.64, -32.38],
    ],
  },
  foy: {
    allies: [
      [140.95, 955.45],
      [150.33, 960.42],
      [158.46, 962.95],
    ],
    axis: [
      [61.78, -939.56],
      [74.01, -938.72],
      [87.83, -938.72],
    ],
  },
  hill400: {
    allies: [
      [-931.64, 96.81],
      [-928.71, 114.04],
      [-927.42, 125.84],
    ],
    axis: [
      [889.75, 53.94],
      [884.02, 64.28],
      [881.19, 78.64],
    ],
  },
  hurtgenforest: {
    allies: [
      [-920.89, -49.55],
      [-935.78, -39.83],
      [-921.89, -28.98],
    ],
    axis: [
      [911.98, 104.28],
      [911.98, 112.27],
      [911.98, 119.63],
    ],
  },
  kharkov: {
    allies: [
      [56.44, -945.55],
      [65.07, -941.32],
      [76.07, -937.17],
    ],
    axis: [
      [-33.52, 907.3],
      [-15.94, 908.87],
      [2.06, 916.24],
    ],
  },
  kharkovNight: {
    allies: [
      [56.43, -945.55],
      [65.07, -941.32],
      [76.62, -938.54],
    ],
    axis: [
      [-33.52, 907.3],
      [-15.94, 908.87],
      [2.06, 916.24],
    ],
  },
  kursk: {
    allies: [
      [39.88, -916.04],
      [48.34, -915.43],
      [56.41, -913.41],
    ],
    axis: [
      [-15.83, 910.86],
      [-5.85, 913.24],
      [2.49, 919.35],
    ],
  },
  omahabeach: {
    allies: [
      [793.28, 37.03],
      [778.48, 68.3],
      [784.68, 95.15],
    ],
    axis: [
      [-937.42, -6.62],
      [-938.08, 17.28],
      [-933.7, 41.31],
    ],
  },
  stmariedumont: {
    allies: [
      [10.37, -954.26],
      [18.61, -955.71],
      [38.5, -953.42],
    ],
    axis: [
      [-71.47, 958.8],
      [-58.57, 954.95],
      [-42.36, 950.28],
    ],
  },
  stmereeglise: {
    allies: [
      [919.52, -24.32],
      [919.52, -10.57],
      [919.52, 5.59],
    ],
    axis: [
      [-951.77, 2.36],
      [-951.11, 10.27],
      [-950.42, 18.58],
    ],
  },
  utahbeach: {
    allies: [
      [779.32, 26.39],
      [783.34, 46.28],
      [777.88, 66.17],
    ],
    axis: [
      [-916.49, -18.29],
      [-917.14, -7.52],
      [-917.38, 2.21],
    ],
  },
};

export function artillery(map, night = false) {
  return (night && positions[map.id + "Night"]) || positions[map.id];
}

export function coversArtillery(zone, map, owner) {
  if (zone.kind !== "artillery" || zone.team !== opposite[owner]) return false;
  return artillery(map)[owner].every(([x, y]) =>
    zone.rectangles.some((r) =>
      inside(
        {
          x: (x / map.width_m + 0.5) * scale,
          y: (y / map.width_m + 0.5) * scale,
        },
        r
      )
    )
  );
}

export function artilleryZone(zones, map, owner, title) {
  const day = artillery(map)[owner];
  const night = artillery(map, true)[owner];
  const project = (v) => Math.round((v / map.width_m + 0.5) * scale);
  // One small box per emplacement, not a single strip across the whole front.
  // Include the small night offsets on Kharkov and Stalingrad.
  const rectangles = day.map(([x, y], i) => {
    const [nx, ny] = night[i];
    return clipArea(
      {
        x1: project(Math.min(x, nx) - 25),
        y1: project(Math.min(y, ny) - 25),
        x2: project(Math.max(x, nx) + 25),
        y2: project(Math.max(y, ny) + 25),
      },
      map.playable
    );
  });
  return {
    ...newZone(zones, map[owner].toUpperCase() + " " + title),
    kind: "artillery",
    team: opposite[owner],
    rectangles,
  };
}
