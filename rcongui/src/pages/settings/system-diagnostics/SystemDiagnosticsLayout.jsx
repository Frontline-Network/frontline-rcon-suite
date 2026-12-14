import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import React from "react";
import { Box } from "@mui/material";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageHeader from "@/components/shared/PageHeader";
import { ControlPageLayout } from "../general-group/ControlPageLayout";

const sectionDefinitions = [
  {
    key: "/settings/services",
    labelKey: "navigation.links.services",
  },
  {
    key: "/settings/others/game-server",
    labelKey: "navigation.links.gameServer",
  },
  {
    key: "/settings/others/crcon",
    labelKey: "navigation.links.crcon",
  },
  {
    key: "/settings/others/steam",
    labelKey: "navigation.links.steam",
  },
  {
    key: "/settings/others/log-stream",
    labelKey: "navigation.links.logStream",
  },
  {
    key: "/settings/others/watch-kill-rate",
    labelKey: "navigation.links.watchKillRate",
  },
];

export default function SystemDiagnosticsLayout({ children }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const sections = sectionDefinitions.map((section) => ({
    ...section,
    label: t(section.labelKey),
  }));
  const activeSection =
    sections.find((section) => location.pathname.endsWith(section.key)) ||
    sections[0];
  const active = activeSection.key;
  const language = (i18n.resolvedLanguage || "de").split("-")[0];

  return (
    <>
      <PageHeader
        eyebrow={t("navigation.groups.systemDiagnostics")}
        title={activeSection.label}
        mobileAction={
          <MobileSectionPicker
            compact
            value={active}
            options={sections.map((item) => ({
              value: item.key,
              label: item.label,
            }))}
            onSelect={navigate}
          />
        }
        subtitle={
          language === "fr"
            ? "Surveillez les services, les connexions et les données de diagnostic dans un même espace."
            : language === "en"
            ? "Monitor services, connections and diagnostic data in one workspace."
            : "Dienste, Verbindungen und Diagnosedaten in einem Arbeitsbereich verwalten."
        }
      />
      <Box
        className="wardogs-system-diagnostics"
        sx={{
          "& .MuiButton-root, & .MuiPaper-root, & .MuiOutlinedInput-root, & .MuiChip-root, & .MuiAlert-root":
            { borderRadius: 0 },
        }}
      >
        <ControlPageLayout
          phoneNavigation={false}
          sections={sections}
          active={active}
          onChange={(path) => navigate(path)}
          navigationWidth="250px"
        >
          {children}
        </ControlPageLayout>
      </Box>
    </>
  );
}
