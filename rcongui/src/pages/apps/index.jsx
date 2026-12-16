import { useEffect } from "react";
import { Box, Typography } from "@mui/material";
import {
  BookOutlined,
  DesktopWindowsOutlined,
  DevicesOutlined,
  HubOutlined,
  InstallMobileOutlined,
  QrCodeScannerOutlined,
  SmartToyOutlined,
} from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { PhoneRow } from "@/components/shared/PhoneControls";
import MobileHeading from "@/components/shared/MobileHeading";
import { InstallSteps } from "@/features/updates/InstallGuide";
import { DeviceList, Pairing, WindowsConnection } from "./DeviceAccess";
import { appSection } from "./sections";

const sections = [
  ["install", InstallMobileOutlined, "/apps#install"],
  ["windows", DesktopWindowsOutlined, "/apps#windows"],
  ["devices", DevicesOutlined, "/apps#devices"],
  ["pairing", QrCodeScannerOutlined, "/apps#frontline-pairing"],
];
const panel = {
  border: "1px solid",
  borderColor: "divider",
  borderRadius: "16px",
  bgcolor: "background.paper",
  minWidth: 0,
};

function AppMenu({ active, phone }) {
  const { t } = useTranslation();
  return (
    <Box component="nav" aria-label={t("apps.title")} sx={{ minWidth: 0 }}>
      <Box sx={{ ...panel, px: 1.25, py: 0.5 }}>
        {sections.map(([key, Icon, to]) => (
          <PhoneRow
            key={key}
            component={Link}
            to={to}
            aria-current={active === key ? "location" : undefined}
            title={t("apps.hub." + key)}
            detail={t("apps.hub." + key + "Hint")}
            icon={
              <Box
                component="span"
                sx={{
                  width: 42,
                  height: 42,
                  borderRadius: "12px",
                  flexShrink: 0,
                  display: "grid",
                  placeItems: "center",
                  bgcolor: active === key ? "primary.main" : "action.selected",
                  color:
                    active === key ? "primary.contrastText" : "primary.main",
                }}
              >
                <Icon />
              </Box>
            }
            sx={{
              py: 1.75,
              minHeight: 80,
              "&:last-child": { borderBottom: 0 },
              "&[aria-current]": { color: "primary.main" },
            }}
          />
        ))}
      </Box>
      <Box sx={{ mt: 2, px: 1 }}>
        <PhoneRow
          component={Link}
          to="/apps/discord-report-bot"
          title={t("navigation.links.discordReportBot")}
          icon={<SmartToyOutlined />}
        />
        {phone && (
          <>
            <PhoneRow
              component={Link}
              to="/settings/integrations"
              title={t("mobileLive.modules")}
              icon={<HubOutlined />}
            />
            <PhoneRow
              component={Link}
              to="/documentation"
              title={t("documentation.title")}
              icon={<BookOutlined />}
            />
          </>
        )}
      </Box>
    </Box>
  );
}

export default function AppsPage() {
  const { t, i18n } = useTranslation();
  const phone = useAuroraPhone();
  const location = useLocation();
  const active = appSection(location) ?? (phone ? null : "install");
  const code =
    new URLSearchParams(location.search)
      .get("desktop_code")
      ?.trim()
      .toUpperCase() ?? "";
  const title = active ? t("apps.hub." + active) : t("apps.title");
  const lang = (i18n.resolvedLanguage || i18n.language || "en").split("-")[0];

  useEffect(() => {
    // Switching sections changes only the fragment, not the route.
    document.getElementById("main-content")?.scrollTo({ top: 0 });
  }, [active, code]);

  return (
    <Box
      className="wardogs-app-page"
      sx={{ py: { xs: 0, md: 2 }, overflowWrap: "anywhere" }}
    >
      {phone ? (
        <MobileHeading
          title={title}
          subtitle={active ? undefined : t("apps.subtitle")}
        />
      ) : (
        <Box sx={{ mb: 3 }}>
          <Typography component="h1" variant="h3" fontWeight={750}>
            {t("apps.title")}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {t("apps.subtitle")}
          </Typography>
        </Box>
      )}
      <Box
        sx={{
          display: { md: "grid" },
          gridTemplateColumns: "minmax(272px, 32%) minmax(0,1fr)",
          gap: 2.5,
          alignItems: "start",
          mt: phone ? 1 : 0,
        }}
      >
        {(!phone || !active) && <AppMenu active={active} phone={phone} />}
        {active && (
          <Box
            component="section"
            aria-label={title}
            sx={{
              ...(!phone && panel),
              p: { xs: 0, md: 3 },
              minWidth: 0,
              "& .MuiButton-root": { minHeight: 46, whiteSpace: "normal" },
              "& .MuiChip-label": { whiteSpace: "normal", py: 0.5 },
              "& .MuiChip-root": { height: "auto", maxWidth: "100%" },
            }}
          >
            {!phone && (
              <Typography component="h2" variant="h5" fontWeight={700} mb={2}>
                {title}
              </Typography>
            )}
            {active === "install" && <InstallSteps lang={lang} />}
            {active === "windows" && (
              <WindowsConnection key={code} code={code} />
            )}
            {active === "devices" && <DeviceList />}
            {active === "pairing" && <Pairing />}
          </Box>
        )}
      </Box>
    </Box>
  );
}
