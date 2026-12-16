// The Windows client and existing pairing links open /apps directly.
export function appSection({ search, hash }) {
  if (new URLSearchParams(search).get("desktop_code")?.trim()) return "windows";
  switch (hash) {
    case "#install":
      return "install";
    case "#windows":
    case "#crcon-desktop":
      return "windows";
    case "#devices":
    case "#crcon-devices":
      return "devices";
    case "#crcon-pairing":
    case "#frontline-pairing":
      return "pairing";
    default:
      return null;
  }
}
