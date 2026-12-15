import { useEffect } from "react";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import {PhoneRow} from "@/components/shared/PhoneControls";
import {BookOutlined,HubOutlined} from "@mui/icons-material";
import MobileHeading from "@/components/shared/MobileHeading";
import MobileDisclosure from "@/components/shared/MobileDisclosure";
import {
  AutoAwesome as AiIcon,
  Forum as ForumIcon,
  Language as LanguageIcon,
  PhoneAndroid as PhoneAndroidIcon,
  QrCode2 as QrCodeIcon,
  Security as SecurityIcon,
  SmartToy as DiscordBotIcon,
} from "@mui/icons-material";
import { Box, Button, Card, CardContent, Chip, Grid2 as Grid, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useLocation } from "react-router-dom";
import CrconAppSettings from "@/pages/settings/general-group/crcon-app";

const FrontlineAppsPage = () => {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  const { hash, search, key } = useLocation();
  useEffect(() => {
    if (hash !== "#frontline-pairing" && !new URLSearchParams(search).has("desktop_code")) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById("frontline-pairing")?.scrollIntoView({ block: "start" })
    );
    return () => cancelAnimationFrame(frame);
  }, [hash, search, key]);
  const companionUrl = "https://webapp.fln.gg";

  return (
    <Box className="wardogs-app-page" sx={{ py: { xs: 2, md: 2.5 } }}>
      {phone ? (
        <MobileHeading title="Apps" subtitle={t("apps.subtitle")} />
      ) : (
        <>
          <Typography
            variant="overline"
            color="primary.main"
            sx={{ fontWeight: 700 }}
          >
            {t("apps.eyebrow")}
          </Typography>
          <Typography
            component="h1"
            variant="h3"
            sx={{ textTransform: "uppercase" }}
          >
            {t("apps.title")}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
            {t("apps.subtitle")}
          </Typography>
        </>
      )}

      <Grid
        className="wardogs-app-catalog"
        container
        spacing={2}
        sx={{ mt: phone ? 1 : 2.5 }}
      >
        <Grid size={{ xs: 12, lg: 6 }} sx={{order:phone?1:0}}>
          <Card
            sx={(theme) => ({
              height: "100%",
              border: "1px solid",
              borderColor: "primary.main",
              background: `linear-gradient(125deg, ${theme.palette.background.paper} 0%, ${theme.palette.action.hover} 100%)`,
            })}
          >
            <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
              <Stack spacing={phone ? 1 : 2.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box sx={{ display: "grid", placeItems: "center", width: 52, height: 52, borderRadius: 2, bgcolor: "primary.main", color: "primary.contrastText" }}>
                    <PhoneAndroidIcon fontSize="large" />
                  </Box>
                  <Box>
                    <Typography variant="h4" sx={{ fontWeight: 700 }}>{t("apps.frontline.title")}</Typography>
                    <Typography color="text.secondary">{t("apps.frontline.description")}</Typography>
                  </Box>
                </Stack>

                <MobileDisclosure label={t("common.information")}>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1}
                    useFlexGap
                    flexWrap="wrap"
                  >
                    <Chip
                      icon={<SecurityIcon />}
                      label={t("apps.frontline.security")}
                    />
                    <Chip
                      icon={<QrCodeIcon />}
                      label={t("apps.frontline.qr")}
                    />
                    <Chip
                      icon={<LanguageIcon />}
                      label={t("apps.frontline.devices")}
                    />
                  </Stack>

                  <Typography variant="body2" color="text.secondary">
                    {t("apps.frontline.detail")}
                  </Typography>
                </MobileDisclosure>

                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                  <Button component={RouterLink} to={{ search, hash: "#frontline-pairing" }} variant="contained">
                    {t("apps.frontline.setup")}
                  </Button>
                  <Button component="a" href={companionUrl} target="_blank" rel="noreferrer" variant="outlined">
                    {t("apps.frontline.open")}
                  </Button>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Card
            sx={{
              height: "100%",
              border: "1px solid rgba(88, 101, 242, 0.65)",
              background: "linear-gradient(135deg, rgba(88, 101, 242, 0.2) 0%, rgba(88, 101, 242, 0.04) 70%)",
            }}
          >
            <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
              <Stack spacing={phone ? 1 : 2.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Box sx={{ display: "grid", placeItems: "center", width: 52, height: 52, borderRadius: 2, bgcolor: "#5865F2", color: "white" }}>
                    <DiscordBotIcon fontSize="large" />
                  </Box>
                  <Box>
                    <Typography variant="h4" sx={{ fontWeight: 700 }}>{t("apps.discord.title")}</Typography>
                    <Typography color="text.secondary">{t("apps.discord.description")}</Typography>
                  </Box>
                </Stack>

                <MobileDisclosure label={t("common.information")}>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1}
                    useFlexGap
                    flexWrap="wrap"
                  >
                    <Chip
                      icon={<ForumIcon />}
                      label={t("apps.discord.reports")}
                    />
                    <Chip
                      icon={<SecurityIcon />}
                      label={t("apps.discord.permissions")}
                    />
                    <Chip icon={<AiIcon />} label={t("apps.discord.ai")} />
                  </Stack>

                  <Typography variant="body2" color="text.secondary">
                    {t("apps.discord.detail")}
                  </Typography>
                </MobileDisclosure>

                <Button
                  component={RouterLink}
                  to="/apps/discord-report-bot"
                  variant="contained"
                  sx={{ alignSelf: "flex-start", bgcolor: "#5865F2", "&:hover": { bgcolor: "#4752C4" } }}
                >
                  {t("apps.discord.setup")}
                </Button>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      {phone&&<Box sx={{mt:2}}><PhoneRow component={RouterLink} to="/settings/integrations" title={t("mobileLive.modules")} icon={<HubOutlined/>}/><PhoneRow component={RouterLink} to="/documentation" title={t("documentation.title")} icon={<BookOutlined/>}/></Box>}
      <Box id="frontline-pairing" sx={{ mt: 3, scrollMarginTop: 16 }}>
        <CrconAppSettings showUtilities={false} frontlinePresentation />
      </Box>
    </Box>
  );
};

export default FrontlineAppsPage;
