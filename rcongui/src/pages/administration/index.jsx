import phoneStyles from "./administration-phone.css?inline";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  LinearProgress,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useColorScheme, useTheme } from "@mui/material/styles";
import PageHeader from "@/components/shared/PageHeader";
import { useAppStore } from "@/stores/app-state";

const adminPath = (path) => /^\/admin(?:\/|$)/.test(path);
const workspacePath = (path) =>
  path.replace(/^\/admin(?=\/|$)/, "/administration");
const frameSource = (path, language) => {
  const url = new URL(
    path.replace(/^\/administration\/?/, "/admin/"),
    window.location.origin
  );
  url.searchParams.set("embedded", "1");
  url.searchParams.set("ui_language", language);
  return url.href;
};

export default function Administration() {
  const location = useLocation();
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const theme = useTheme();
  const { mode, systemMode } = useColorScheme();
  const resolvedMode =
    (mode === "system" ? systemMode : mode) || theme.palette.mode;
  const palette = theme.colorSchemes?.[resolvedMode]?.palette || theme.palette;
  const code = (i18n.resolvedLanguage || "en").split("-")[0];
  const language = ["de", "en", "fr"].includes(code) ? code : "en";
  const copy = (de, en, fr) => ({ de, en, fr }[language]);
  const frameLanguage = useRef(language);
  const frame = useRef(null);
  const [height, setHeight] = useState(700);
  const [links, setLinks] = useState([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const framePath = useRef("");
  const pendingNavigation = useRef(true);
  const appearance = useAppStore(
    (state) => state.appearancePreview || state.appearance
  );
  const initialSource = useRef(
    frameSource(location.pathname + location.search, language)
  );

  const sendAppearance = () =>
    frame.current?.contentWindow?.postMessage(
      {
        type: "crcon-admin-appearance",
        preset: appearance.preset,
        mode: resolvedMode,
        wardogsStyle: appearance.wardogsStyle,
        customAccent: appearance.customAccent,
        colors: {
          background: palette.background.default,
          panel: palette.background.paper,
          text: palette.text.primary,
          loud: palette.text.primary,
          muted: palette.text.secondary,
          accent: palette.primary.main,
          contrast: palette.primary.contrastText,
          link:
            resolvedMode === "light"
              ? palette.primary.dark
              : palette.primary.light,
          border: palette.divider,
          hover: palette.action.hover,
          selected: palette.action.selected,
          error: palette.error.main,
        },
      },
      window.location.origin
    );

  useEffect(() => {
    const receive = (event) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== frame.current?.contentWindow
      )
        return;
      if (pendingNavigation.current) return;
      const data = event.data;
      if (
        data?.type === "crcon-admin-page" &&
        typeof data.path === "string" &&
        adminPath(data.path)
      ) {
        setReady(true);
        setFailed(false);
        if (Number.isFinite(data.height))
          setHeight(Math.max(300, Math.min(100000, data.height)));
        if (Array.isArray(data.links))
          setLinks(
            data.links.filter(
              (item) =>
                typeof item.url === "string" &&
                adminPath(item.url) &&
                typeof item.title === "string"
            )
          );
        const nextPath = workspacePath(data.path);
        if (framePath.current && framePath.current !== nextPath)
          document.getElementById("main-content")?.scrollTo({ top: 0 });
        framePath.current = nextPath;
        if (framePath.current !== location.pathname + location.search)
          navigate(framePath.current, { replace: true });
        sendAppearance();
      } else if (
        data?.type === "crcon-admin-exit" &&
        typeof data.path === "string" &&
        /^\/(?!\/)/.test(data.path)
      ) {
        navigate(data.path);
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [
    location.pathname,
    location.search,
    navigate,
    appearance,
    palette,
    resolvedMode,
  ]);

  useEffect(() => {
    const path = location.pathname + location.search;
    if (
      (framePath.current && framePath.current !== path) ||
      frameLanguage.current !== language
    ) {
      setReady(false);
      setFailed(false);
      pendingNavigation.current = true;
      frameLanguage.current = language;
      frame.current.src = frameSource(path, language);
    }
  }, [location.pathname, location.search, language]);

  useEffect(() => {
    sendAppearance();
  }, [appearance, palette, resolvedMode]);
  useEffect(() => {
    if (ready) return undefined;
    const timeout = window.setTimeout(() => setFailed(true), 15000);
    return () => window.clearTimeout(timeout);
  }, [ready]);

  const phone = useAuroraPhone();

  // The embedded Django page owns its markup. Apply the phone layout only
  // inside this same-origin frame and remove it when the breakpoint changes.
  useEffect(() => {
    const iframe = frame.current;
    if (!phone || !iframe) return;
    let style;
    function applyLayout() {
      const doc = iframe.contentDocument;
      if (!doc?.head || !adminPath(doc.location.pathname)) return;
      style?.remove();
      style = doc.createElement("style");
      style.textContent = phoneStyles;
      doc.head.appendChild(style);
    }
    applyLayout();
    iframe.addEventListener("load", applyLayout);
    return () => {
      iframe.removeEventListener("load", applyLayout);
      style?.remove();
    };
  }, [phone]);
  const items = [
    { url: "/admin/", title: copy("Übersicht", "Overview", "Vue d’ensemble") },
    ...links,
  ];
  const active =
    [...items]
      .reverse()
      .find((item) => location.pathname.startsWith(workspacePath(item.url)))
      ?.url || false;
  const editing = location.pathname.match(
    /^\/administration\/auth\/(user|group)\/[^/]+\/change\/?$/
  );
  const title = editing
    ? editing[1] === "user"
      ? copy("Konto bearbeiten", "Edit account", "Modifier le compte")
      : copy("Gruppe bearbeiten", "Edit group", "Modifier le groupe")
    : items.find((item) => item.url === active && item.url !== "/admin/")
        ?.title;
  const description = copy(
    "Benutzer, Berechtigungen und Zugänge verwalten.",
    "Manage users, permissions and access.",
    "Gérer les utilisateurs, les autorisations et les accès."
  );
  const help = (
    <Button component={Link} to="/documentation?topic=roles">
      {copy(
        "Hilfe zu Rollen und Rechten",
        "Roles and permissions help",
        "Aide sur les rôles et les autorisations"
      )}
    </Button>
  );
  return (
    <Box sx={{ minWidth: 0 }}>
      <PageHeader
        title={(phone && title) || "Administration"}
        subtitle={
          phone ? (
            <>
              {description}
              <br />
              {help}
            </>
          ) : (
            description
          )
        }
        actions={phone ? null : help}
        mobileAction={
          phone && (
            <MobileSectionPicker
              compact
              label={copy(
                "Verwaltungsbereiche",
                "Administration areas",
                "Rubriques d’administration"
              )}
              value={active}
              options={items.map((item) => ({
                value: item.url,
                label: item.title,
              }))}
              onSelect={(url) => navigate(workspacePath(url))}
              sx={{ mb: 1 }}
            />
          )
        }
      />
      {!phone && (
        <Tabs
          value={active}
          variant="scrollable"
          scrollButtons="auto"
          aria-label={copy(
            "Verwaltungsbereiche",
            "Administration areas",
            "Rubriques d’administration"
          )}
          sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}
        >
          {items.map((item) => (
            <Tab
              component={Link}
              key={item.url}
              to={workspacePath(item.url)}
              value={item.url}
              label={item.title}
            />
          ))}
        </Tabs>
      )}
      {!ready && !failed && (
        <LinearProgress
          aria-label={copy(
            "Verwaltung wird geladen",
            "Loading administration",
            "Chargement de l’administration"
          )}
        />
      )}
      {failed && (
        <Stack
          role="alert"
          gap={1.5}
          sx={{ p: 3, border: 1, borderColor: "divider", borderRadius: 2 }}
        >
          <Typography>
            {copy(
              "Die Verwaltung konnte nicht geladen werden.",
              "Administration could not be loaded.",
              "Impossible de charger l’administration."
            )}
          </Typography>
          <Button
            component="a"
            href="/admin/?standalone=1"
            target="_blank"
            rel="noopener"
          >
            {copy(
              "Verwaltung separat öffnen",
              "Open administration separately",
              "Ouvrir l’administration séparément"
            )}
          </Button>
        </Stack>
      )}
      <Box
        component="iframe"
        ref={frame}
        src={initialSource.current}
        title={copy(
          "Benutzer- und Rechteverwaltung",
          "User and permission administration",
          "Gestion des utilisateurs et des autorisations"
        )}
        onLoad={() => {
          pendingNavigation.current = false;
          frame.current?.contentWindow?.postMessage(
            { type: "crcon-admin-request-page" },
            window.location.origin
          );
        }}
        sx={{
          display: failed ? "none" : "block",
          width: "100%",
          height,
          border: 0,
          colorScheme: resolvedMode,
        }}
      />
    </Box>
  );
}
