import { useQuery } from "@tanstack/react-query";
import { gameQueryOptions } from "@/queries/game-query";
import { ButtonBase, Stack, Box } from "@mui/material";
import { ArrowBackIosNew } from "@mui/icons-material";
import { Link, useLocation, useMatches } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAppStore } from "@/stores/app-state";
import ThemedBrandMark from "../ThemedBrandMark";
import ServerStatus from "@/components/Header/server-status";
import { appSection } from "@/pages/apps/sections";
import AuroraMapHeader from "@/components/shared/AuroraMapHeader";

function parent(path, location) {
  const player = path.match(/^(\/records\/players\/[^/]+)\/(.+)/);
  if (player) return [player[1], "mobileLive.records"];
  if (path === "/records/players") return;
  if (path.startsWith("/records/players/"))
    return ["/records/players", "mobileLive.records"];
  if (path.startsWith("/settings/integrations/"))
    return ["/settings/integrations", "mobileLive.modules"];
  if (path.startsWith("/records/blacklists/"))
    return ["/records/blacklists", "navigation.links.blacklist"];
  if (path.startsWith("/stats/games/"))
    return ["/stats/games", "navigation.links.games"];
  if (path.startsWith("/administration/"))
    return ["/administration", "mobileLive.admin"];
  if (path.startsWith("/apps/") || (path === "/apps" && appSection(location)))
    return ["/apps", "apps.title"];
  if (path.startsWith("/settings/maps/rotation/"))
    return ["/settings/maps/rotation", "navigation.links.rotation"];
  if (path.startsWith("/settings/maps/votemap/"))
    return ["/settings/maps/votemap", "navigation.links.votemap"];
  if (path.startsWith("/settings/maps/")) return ["/", "mobileLive.server"];
  if (/^\/views\/(team|live-map|autobalancer)/.test(path))
    return ["/views/live", "navigation.workspaces.live"];
  if (/^\/stats\//.test(path)) return [null, "navigation.groups.stats"];
  if (/^\/records\/(blacklists|vips)|^\/settings\/profanity/.test(path))
    return ["/records/players", "navigation.links.players"];
  if (path.startsWith("/records/")) return [null, "navigation.groups.records"];
  if (/^\/settings\/(templates|player-languages|broadcast|welcome)/.test(path))
    return [null, "mobileLive.messages"];
  if (
    /^\/settings\/(automods|autosettings|others\/(?!game-server|crcon|steam|log-stream))/.test(
      path
    )
  )
    return [null, "navigation.groups.automation"];
  if (path === "/settings/general") return ["/", "mobileLive.server"];
  if (path.startsWith("/settings/") && path !== "/settings/integrations")
    return ["/settings/general", "mobileLive.settings"];
  if (["/updates", "/documentation"].includes(path))
    return [null, "navigation.workspaces.system"];
}

export default function MobileMatchHeader({ viewedMap, actionsRef, ...props }) {
  const location = useLocation();
  const { pathname } = location;
  const [to, key] = parent(pathname.replace(/\/$/, ""), location) ?? [];
  const { t } = useTranslation();
  const open = useAppStore((s) => s.toggleMobileMenu);
  const matches = useMatches();
  // Observe the active detail query without starting a second request.
  const archiveId = pathname.match(/^\/stats\/games\/([^/]+)/)?.[1];
  const { data: archive } = useQuery({
    ...gameQueryOptions.detail(archiveId),
    enabled: false,
  });
  const name =
    to?.startsWith("/records/players/") &&
    matches
      .map((m) => m.data?.profile)
      .map((p) => p?.account?.name ?? p?.names?.[0]?.name ?? p?.soldier?.name)
      .find(Boolean);
  return (
    <AuroraMapHeader
      {...props}
      expanded={pathname === "/"}
      archive={archiveId ? archive?.map ?? null : viewedMap}
    >
      {key ? (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
        >
          <ButtonBase
            data-banner=""
            aria-label={t(to ? "common.back" : "navigation.openMenu")}
            {...(to ? { component: Link, to } : { onClick: () => open(true) })}
            sx={{
              minWidth: 0,
              maxWidth: "100%",
              minHeight: 48,
              gap: 1.5,
              fontSize: 18,
              fontWeight: 600,
              textShadow: "inherit",
              textAlign: "left",
            }}
          >
            <ArrowBackIosNew fontSize="small" />
            <Box
              component="span"
              sx={{
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
              }}
            >
              {name || t(key)}
            </Box>
          </ButtonBase>
          {key === "mobileLive.records" && (
            <Box sx={{ flexShrink: 0 }} ref={actionsRef} />
          )}
        </Stack>
      ) : (
        <Stack direction="row" gap={1.5} alignItems="start">
          <ThemedBrandMark
            alt="Frontline"
            sx={{
              width: 36,
              height: 36,
              mt: 0.5,
              flexShrink: 0,
              filter: "drop-shadow(0 1px 3px #0008)",
            }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <ServerStatus variant="banner" mapIsHeading={pathname === "/"} />
          </Box>
        </Stack>
      )}
    </AuroraMapHeader>
  );
}
