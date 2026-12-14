import { Box, IconButton, Stack } from "@mui/material";
import { ArrowBackIosNew } from "@mui/icons-material";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ThemedBrandMark from "../ThemedBrandMark";
import ServerStatus from "@/components/Header/server-status";
import AuroraMapHeader from "@/components/shared/AuroraMapHeader";

function parentPath(path) {
  const match = path.match(
    /^(\/records\/players|\/stats\/games|\/records\/blacklists|\/settings\/maps\/(?:rotation|votemap)|\/settings\/integrations|\/apps)\/(.+)/
  );
  if (!match) return null;
  if (match[1] === "/records/players" && match[2].includes("/")) {
    return `${match[1]}/${match[2].split("/")[0]}`;
  }
  return match[1];
}

export default function MobileMatchHeader(props) {
  const { pathname } = useLocation();
  const back = parentPath(pathname);
  const { t } = useTranslation();
  return (
    <AuroraMapHeader {...props}>
      <Stack direction="row" gap={2} alignItems="start">
        {back ? (
          <IconButton
            component={Link}
            to={back}
            aria-label={t("common.back")}
            sx={{ width: 44, height: 44, color: "#fff", ml: -1 }}
          >
            <ArrowBackIosNew />
          </IconButton>
        ) : (
          <ThemedBrandMark
            alt="Frontline"
            sx={{ width: 36, height: 36, mt: 1, ml: 0.5 }}
          />
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <ServerStatus variant="banner" />
        </Box>
      </Stack>
    </AuroraMapHeader>
  );
}
