import "@/i18n/register-settings-panels";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  Divider,
  Grid2 as Grid,
  Stack,
  Typography,
} from "@mui/material";
import { Cached as CacheIcon, Link as LinkIcon } from "@mui/icons-material";
import { useMutation } from "@tanstack/react-query";
import { cmd } from "@/utils/fetchUtils";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import PhoneUtilities from "./PhoneUtilities";
import { ControlPageLayout } from "../ControlPageLayout";

export default function ServerUtilities() {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  // Flush Cache Mutation
  const flushCacheMutation = useMutation({
    mutationFn: () => cmd.CLEAR_APPLICATION_CACHE({ throwRouteError: false }),
    onSuccess: () => {
      toast.success(t("settings.mobile.cacheFlushed"));
    },
    onError: (error) => {
      toast.error(`${t("settings.mobile.cacheFlushFailed")}: ${error.message}`);
    },
  });

  // Reconnect Gameserver Mutation
  const reconnectMutation = useMutation({
    mutationFn: () => cmd.RECONNECT_GAME_SERVER({ throwRouteError: false }),
    onSuccess: () => {
      toast.success(t("settings.mobile.reconnected"));
    },
    onError: (error) => {
      toast.error(`${t("settings.mobile.reconnectFailed")}: ${error.message}`);
    },
  });

  const handleFlushCache = () => {
    flushCacheMutation.mutate();
  };

  const handleReconnect = () => {
    reconnectMutation.mutate();
  };

  if (phone)
    return (
      <PhoneUtilities
        cache={flushCacheMutation}
        reconnect={reconnectMutation}
      />
    );
  return (
    <ControlPageLayout
      sections={[
        { key: "utilities", label: t("settingsPanels.mobile.utilities") },
      ]}
      active="utilities"
      onChange={() =>
        document
          .getElementById("crcon-utilities")
          ?.scrollIntoView({ block: "start" })
      }
    >
      <Grid
        container
        spacing={1.5}
        sx={{
          p: 1.5,
          "& .MuiButton-root, & .MuiCard-root": { borderRadius: 0 },
        }}
      >
        {/* Flush Cache Card */}
        <Grid
          id="crcon-utilities"
          size={{ xs: 12, md: 6 }}
          sx={{ scrollMarginTop: 96 }}
        >
          <Card
            elevation={0}
            sx={{ border: "1px solid", borderColor: "divider" }}
          >
            <CardHeader
              avatar={<CacheIcon color="primary" />}
              title={t("settings.mobile.cacheTitle")}
              subheader={t("settings.mobile.cacheSubtitle")}
            />
            <Divider flexItem sx={{ mt: 1, mb: 2 }} />
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="body2" color="text.secondary">
                  {t("settings.mobile.cacheDescription")}
                </Typography>
                <Alert severity="warning">
                  {t("settings.mobile.cacheWarning")}
                </Alert>
                <Button
                  variant="contained"
                  color="warning"
                  onClick={handleFlushCache}
                  disabled={flushCacheMutation.isPending}
                  startIcon={<CacheIcon />}
                >
                  {flushCacheMutation.isPending
                    ? t("settings.mobile.flushing")
                    : t("settings.mobile.flushCache")}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        {/* Reconnect Gameserver Card */}
        <Grid size={{ xs: 12, md: 6 }}>
          <Card
            elevation={0}
            sx={{ border: "1px solid", borderColor: "divider" }}
          >
            <CardHeader
              avatar={<LinkIcon color="primary" />}
              title={t("settings.mobile.connectionTitle")}
              subheader={t("settings.mobile.connectionSubtitle")}
            />
            <Divider flexItem sx={{ mt: 1, mb: 2 }} />
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="body2" color="text.secondary">
                  {t("settings.mobile.connectionDescription")}
                </Typography>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleReconnect}
                  disabled={reconnectMutation.isPending}
                  startIcon={<LinkIcon />}
                >
                  {reconnectMutation.isPending
                    ? t("settings.mobile.reconnecting")
                    : t("settings.mobile.reconnect")}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </ControlPageLayout>
  );
}
