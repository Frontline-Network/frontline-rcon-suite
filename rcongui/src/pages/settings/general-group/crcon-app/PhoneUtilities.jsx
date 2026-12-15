import "@/i18n/register-settings-panels";
import { useState } from "react";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import {
  Cached,
  LinkOutlined,
  PhoneAndroidOutlined,
} from "@mui/icons-material";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PhoneRow } from "@/components/shared/PhoneControls";
import MobileSheet from "@/components/shared/MobileSheet";

export default function PhoneUtilities({ cache, reconnect }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(null);
  const items = [
    {
      key: "cache",
      icon: <Cached color="primary" />,
      title: t("settings.mobile.cacheTitle"),
      summary: t("settings.mobile.cacheSubtitle"),
      description: t("settings.mobile.cacheDescription"),
      warning: t("settings.mobile.cacheWarning"),
      action: t("settings.mobile.flushCache"),
      mutation: cache,
    },
    {
      key: "connection",
      icon: <LinkOutlined color="primary" />,
      title: t("settings.mobile.connectionTitle"),
      summary: t("settings.mobile.connectionSubtitle"),
      description: t("settings.mobile.connectionDescription"),
      action: t("settings.mobile.reconnect"),
      mutation: reconnect,
    },
  ];
  const active = items.find(({ key }) => key === selected);
  const close = () => setSelected(null);
  return (
    <Box>
      {items.map(({ key, icon, title, summary, mutation }) => (
        <PhoneRow
          key={key}
          icon={icon}
          title={title}
          detail={summary}
          disabled={mutation.isPending}
          aria-haspopup="dialog"
          onClick={() => setSelected(key)}
        />
      ))}
      <PhoneRow
        icon={<PhoneAndroidOutlined color="primary" />}
        title={t("settingsPanels.mobile.pairing")}
        detail={t("settings.mobile.subtitle")}
        component={Link}
        to="/apps#frontline-pairing"
      />
      <MobileSheet open={!!active} onClose={close} title={active?.title}>
        {active && (
          <Stack gap={2} sx={{ px: 1, pb: 1 }}>
            <Typography>{active.description}</Typography>
            {active.warning && (
              <Alert severity="warning">{active.warning}</Alert>
            )}
            <Button
              variant="contained"
              color={active.warning ? "warning" : "primary"}
              disabled={active.mutation.isPending}
              onClick={() => {
                active.mutation.mutate();
                close();
              }}
            >
              {active.action}
            </Button>
          </Stack>
        )}
      </MobileSheet>
    </Box>
  );
}
