export const getMobileNavigationValue = (pathname, aurora = false) => {
  if (aurora) {
    if (/^\/views\/(team|autobalancer)(\/|$)/.test(pathname))
      return "operations";
    if (
      /^\/settings\/(general|game|admin-cam-notifications|server-name|services|console-admins|others\/(game-server|crcon|steam|log-stream))(\/|$)/.test(
        pathname
      )
    )
      return "server-operations";
    if (
      /^\/records\/(blacklists|vips)|^\/settings\/profanity-filter/.test(
        pathname
      )
    )
      return "players";
  }
  if (pathname.startsWith("/incidents")) return "incidents";
  if (pathname.startsWith("/records/players")) return "players";
  if (pathname.startsWith("/views/live")) return "operations";
  if (pathname === "/" || pathname.startsWith("/mobile/operations")) {
    return "server-operations";
  }
  if (
    pathname.startsWith("/views/team") ||
    pathname.startsWith("/views/autobalancer") ||
    pathname.startsWith("/settings/maps") ||
    pathname.startsWith("/settings/autosettings")
  ) {
    return "server-operations";
  }
  return "more";
};
