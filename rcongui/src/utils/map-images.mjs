import { normalizeGame } from "./game-context.js";

const HLLV_NAMES = {
  a: "Vạn Tường",
  b: "Quảng Ngãi",
  c: "Huế Outskirts",
  d: "Đăk Tô Airfield",
  e: "Cam Ranh Port",
  f: "Thanh Hòa Bridge",
  g: "Khe Sanh",
};

// Archived rounds may have only the internal map identifier as a title.
export function getMapDisplayName(layer) {
  const name = layer?.map?.pretty_name || layer?.pretty_name;
  const code = /^wdev[_-]?([a-g])(?:[_-].*)?$/i.exec(name || layer?.map?.id || layer?.id);
  return code ? HLLV_NAMES[code[1].toLowerCase()] : name;
}

const normalizeMapIdentifier = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d");

const HLLV_IMAGE_SUFFIX_BY_NAME = new Map(
  Object.entries(HLLV_NAMES).map(([suffix, name]) => [normalizeMapIdentifier(name), suffix])
);

const getLayerIdentifiers = (layer) => [
  layer?.image_name,
  layer?.id,
  layer?.name,
  layer?.pretty_name,
  layer?.map?.id,
  layer?.map?.name,
  layer?.map?.pretty_name,
  layer?.map?.shortname,
];

const getHllvImageSuffix = (layer) => {
  const identifiers = getLayerIdentifiers(layer).map(normalizeMapIdentifier);

  for (const identifier of identifiers) {
    const mapIdMatch = identifier.match(
      /(?:^|[^a-z0-9])wdev[_-]?([a-g])(?:[^a-z0-9]|$)/
    );
    if (mapIdMatch) return mapIdMatch[1];
  }

  for (const identifier of identifiers) {
    for (const [mapName, suffix] of HLLV_IMAGE_SUFFIX_BY_NAME) {
      if (identifier.includes(mapName)) return suffix;
    }
  }

  return null;
};

// Old history entries can still carry unknown.webp. Resolve their original
// layer ID, including the two different attacking factions.
function balatonLayout(layer) {
  const ids = getLayerIdentifiers(layer);
  if (!ids.some((id) => /^lake[ _-]?balaton(?:[ _.-]|$)/i.test(id))) return null;
  return layer?.game_mode === "skirmish" || ids.some((id) => /[ _-]skirmish(?:[ _.-]|$)/i.test(id))
    ? "lakebalaton-skirmish"
    : "lakebalaton";
}

export const resolveMapImageName = (layer, fallback = null) => {
  if (balatonLayout(layer)) {
    const id = normalizeMapIdentifier(layer?.id);
    if (/^lakebalaton_(?:(?:warfare|offensiveger|offensiverus|skirmish)_(?:day|dawn|dusk)|conquest_day)$/.test(id)) {
      return id.replace("_warfare", "").replaceAll("_", "-") + ".webp";
    }
    return layer?.image_name?.startsWith("lakebalaton-") ? layer.image_name : "lakebalaton-day.webp";
  }
  const hllvSuffix = getHllvImageSuffix(layer);
  if (hllvSuffix) return `wdev_${hllvSuffix}-day.webp`;

  return layer?.image_name || fallback;
};

export const getMapImageSrc = (layer, fallback = null) => {
  const imageName = resolveMapImageName(layer, fallback);
  return imageName ? `/maps/${imageName}` : null;
};

// Never show artwork from the previous game while server and match
// updates arrive independently. Unknown maps use the header's gradient.
export function getMobileMapBanner(layer, game) {
  let name = resolveMapImageName(layer);
  if (!name || name.startsWith("unknown")) {
    const id = normalizeMapIdentifier(layer?.map?.id || layer?.id?.split("_")[0] || layer?.map?.pretty_name).replace(/[^a-z0-9]/g, "");
    if (!HLL_LIVE_MAP_IDS.has(id)) return null;
    const variant = normalizeMapIdentifier(layer?.environment || layer?.id?.split("_").pop());
    const environment = ["dawn", "dusk", "night", "rain", "overcast"].includes(variant) ? variant : "day";
    name = `${id}-${environment}.webp`;
  }
  if (!/^[a-z0-9_-]+\.webp$/i.test(name)) return null;
  const vietnam = name.startsWith("wdev_");
  const currentGame = normalizeGame(game);
  if (currentGame && vietnam !== (currentGame === "hllv")) return null;
  if (name === "wdev_g-day.webp") return "/backgrounds/aurora-khe-sanh.jpg";
  if (name === "foy-night.webp") return "/backgrounds/aurora-foy.jpg";
  return `/maps/${name}`;
}

export const getMapIconSrc = (layer, fallback = "unknown.webp") =>
  `/maps/icons/${resolveMapImageName(layer, fallback)}`;

export const resolveTacticalMapImageName = (layer, fallback = null) => {
  const layout = balatonLayout(layer);
  if (layout) return `${layout}.webp`;
  const hllvSuffix = getHllvImageSuffix(layer);
  if (hllvSuffix) return `wdev_${hllvSuffix}.webp`;

  const mapIdentifier = layer?.map?.id ?? layer?.map?.name;
  return mapIdentifier ? `${mapIdentifier}.webp` : fallback;
};

const HLL_LIVE_MAP_IDS = new Set([
  "carentan", "driel", "elalamein", "elsenbornridge", "foy", "hill400",
  "hurtgenforest", "junobeach", "kharkov", "kursk", "mortain", "omahabeach",
  "purpleheartlane", "remagen", "smolensk", "stalingrad", "stmariedumont",
  "stmereeglise", "tobruk", "utahbeach",
]);

export function getLiveMapArtwork(layer) {
  const layout = balatonLayout(layer);
  if (layout) {
    return {
      image: `/tac-maps/${layout}.webp`,
      headquarters: `/live-maps/${layout}-hq.svg`,
      grid: true,
    };
  }
  const vietnam = getHllvImageSuffix(layer);
  if (vietnam === "g") {
    return { image: "/live-maps/wdev_g.webp", headquarters: null, grid: false };
  }
  if (vietnam) {
    return {
      image: getTacticalMapImageSrc(layer),
      headquarters: `/live-maps/wdev_${vietnam}-hq.svg`,
      grid: false,
    };
  }
  const id = normalizeMapIdentifier(layer?.map?.id ?? layer?.map?.name);
  if (HLL_LIVE_MAP_IDS.has(id)) {
    return { image: `/live-maps/${id}.webp`, headquarters: null, grid: true };
  }
  return { image: getTacticalMapImageSrc(layer), headquarters: null, grid: false };
}

export const getTacticalMapImageSrc = (layer, fallback = null) => {
  const imageName = resolveTacticalMapImageName(layer, fallback);
  return imageName ? `/tac-maps/${imageName}` : null;
};
