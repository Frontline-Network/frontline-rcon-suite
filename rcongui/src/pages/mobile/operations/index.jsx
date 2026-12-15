import MobileHeading from "@/components/shared/MobileHeading";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import {
  useTheme,
  Box,
  Card,
  CardActionArea,
  CardContent,
  Grid,
  Stack,
  Typography,
} from "@mui/material";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import MapRoundedIcon from "@mui/icons-material/MapRounded";
import BalanceRoundedIcon from "@mui/icons-material/BalanceRounded";
import SmartToyRoundedIcon from "@mui/icons-material/SmartToyRounded";
import DnsRoundedIcon from "@mui/icons-material/DnsRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";

import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

const destinations = [
  {
    key: "teams",
    to: "/views/team",
    icon: GroupsRoundedIcon,
    tone: "info.main",
  },
  {
    key: "maps",
    to: "/settings/maps/change",
    icon: MapRoundedIcon,
    tone: "primary.main",
  },
  {
    key: "balance",
    to: "/views/autobalancer",
    icon: BalanceRoundedIcon,
    tone: "success.main",
  },
  {
    key: "automation",
    to: "/settings/autosettings",
    icon: SmartToyRoundedIcon,
    tone: "warning.main",
  },
  {
    key: "services",
    to: "/settings/services",
    icon: DnsRoundedIcon,
    tone: "success.main",
  },
  {
    key: "settings",
    to: "/settings/general",
    icon: SettingsRoundedIcon,
    tone: "text.secondary",
  },
];

import { useLocation } from "react-router-dom";
import { useGlobalStore } from "@/stores/global-state";
import {
  PhoneMetrics,
  PhoneRow,
  phonePanel,
} from "@/components/shared/PhoneControls";
import { getMapImageSrc } from "@/utils/map-images.mjs";
import { getMapEnvironmentLabel, getMapModeLabel } from "@/utils/mapLabels";
import { unifiedGamemodeName } from "@/pages/settings/maps/objectives/helpers";
import {
  LayersOutlined,
  Search,
  ChatBubbleOutline,
  StarBorder,
  GroupOutlined,
  NotificationsNone,
} from "@mui/icons-material";
function mapDetails(t, layer) {
  if (!layer) return "";
  const mode = unifiedGamemodeName(layer.game_mode);
  const title = layer.map?.pretty_name;
  const details = [
    mode && getMapModeLabel(t, mode),
    layer.environment && getMapEnvironmentLabel(t, layer.environment),
  ].filter(Boolean);
  if (details.length) return details.join(" · ");
  if (!title || !layer.pretty_name?.startsWith(title)) return "";
  return layer.pretty_name.slice(title.length).replace(/^[\s·-]+/, "");
}

function PhoneHub({ overview }) {
  const { t } = useTranslation();
  const quick = useLocation().pathname.startsWith("/mobile/operations");
  const match = useGlobalStore((state) => state.gameState);
  const current = match?.current_map;
  const next = match?.next_map;
  const artwork = getMapImageSrc(next);
  const details = mapDetails(t, current);
  const cards = quick
    ? [
        { to: "/records/players", icon: Search, label: "mobileLive.search" },
        {
          to: "/settings/broadcast-message",
          icon: ChatBubbleOutline,
          label: "navigation.links.broadcastMessage",
        },
        {
          to: "/settings/maps/change",
          icon: MapRoundedIcon,
          label: "navigation.links.changeMap",
        },
        {
          to: "/records/vips",
          icon: StarBorder,
          label: "navigation.links.vips",
        },
      ]
    : [
        ...destinations.slice(0, 3),
        {
          icon: LayersOutlined,
          to: "/settings/maps/rotation",
          label: "navigation.links.rotation",
        },
      ];
  return (
    <Stack gap={1.75} component="section">
      <MobileHeading
        title={
          quick
            ? t("mobileLive.quick")
            : current?.map?.pretty_name ||
              current?.pretty_name ||
              t("mobileLive.server")
        }
        trailing={
          !quick &&
          details && (
            <Box
              sx={{
                maxWidth: "48%",
                flexShrink: 0,
                fontSize: 13,
                lineHeight: 1.35,
                fontWeight: 600,
                textAlign: "center",
                textWrap: "balance",
                px: 1.25,
                py: 0.65,
                bgcolor: "background.paper",
                borderRadius: "16px",
              }}
            >
              {details}
            </Box>
          )
        }
      />
      {quick ? (
        <Box>
          <Typography variant="h6">{t("mobileLive.tasks")}</Typography>
          <PhoneRow
            component={Link}
            to="/incidents"
            icon={<NotificationsNone color="primary" />}
            title={t("incidents.title")}
          />
          <PhoneRow
            component={Link}
            to="/records/session-events"
            icon={<GroupOutlined color="primary" />}
            title={t("navigation.links.sessionEvents")}
          />
        </Box>
      ) : (
        <PhoneMetrics
          items={[
            [t("mobileLive.allies"), match?.num_allied_players],
            [
              t("mobileLive.score"),
              [match?.allied_score ?? "–", match?.axis_score ?? "–"].join(
                " : "
              ),
            ],
            [t("mobileLive.axis"), match?.num_axis_players],
          ]}
        />
      )}
      {overview}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(2,minmax(0,1fr))",
          gap: 1.5,
        }}
      >
        {cards.map(({ to, key, icon: Icon, label }) => (
          <CardActionArea
            component={Link}
            to={to}
            key={to}
            sx={{
              ...phonePanel,
              display: "flex",
              flexDirection: "column",
              alignItems: "stretch",
              justifyContent: "flex-start",
              gap: 1.5,
              p: 1.75,
              minHeight: 104,
              textAlign: "left",
            }}
          >
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
            >
              <Icon color="primary" />
              <ChevronRightRoundedIcon fontSize="small" color="action" />
            </Stack>
            <Box
              sx={{
                fontSize: "clamp(15px,4.2vw,17px)",
                lineHeight: 1.3,
                fontWeight: 700,
                hyphens: "auto",
              }}
            >
              {t(label || "mobileOperations.cards." + key + ".title")}
            </Box>
          </CardActionArea>
        ))}
      </Box>
      {!quick && next && (
        <Box>
          <Typography
            sx={{
              mb: 1,
              mt: 0.5,
              fontSize: 16,
              fontWeight: 600,
              color: "text.secondary",
            }}
          >
            {t("mobileLive.next")}
          </Typography>
          <CardActionArea
            component={Link}
            to="/settings/maps/change"
            sx={{
              ...phonePanel,
              display: "flex",
              alignItems: "end",
              justifyContent: "space-between",
              minHeight: 110,
              p: 1.75,
              color: "#fff",
              textAlign: "left",
              textShadow: "0 1px 5px #000",
              backgroundImage: artwork
                ? `linear-gradient(180deg,#04050915,#05050855 38%,#050508ed),url("${artwork}")`
                : "linear-gradient(#293648,#0b0d12)",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <Box>
              <Box sx={{ fontSize: 21, fontWeight: 700 }}>
                {next.map?.pretty_name || next.pretty_name}
              </Box>
              {mapDetails(t, next)}
            </Box>
            <ChevronRightRoundedIcon />
          </CardActionArea>
        </Box>
      )}
      <Box>
        {destinations
          .filter(({ key }, index) => (quick ? key !== "maps" : index >= 3))
          .map(({ to, key, icon: Icon }) => (
            <PhoneRow
              key={key}
              component={Link}
              to={to}
              title={t("mobileOperations.cards." + key + ".title")}
              icon={<Icon />}
            />
          ))}
        {!quick && (
          <PhoneRow
            component={Link}
            to="/mobile/operations"
            title={t("mobileLive.quick")}
            icon={<StarBorder />}
          />
        )}
      </Box>
    </Stack>
  );
}
export default function MobileOperationsHub({ overview }) {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  const aurora = useTheme().frontline?.appearance?.preset === "wardogs";

  if (phone) return <PhoneHub overview={overview} />;
  return (
    <Box
      component="section"
      aria-labelledby="mobile-operations-title"
      sx={{ pb: 2 }}
    >
      <Stack spacing={0.5} sx={{ mb: 2 }}>
        {!aurora && (
          <Typography color="primary.light" variant="overline">
            {t("mobileOperations.eyebrow")}
          </Typography>
        )}
        <Typography id="mobile-operations-title" component="h1" variant="h4">
          {t(aurora ? "mobileLive.server" : "mobileOperations.title")}
        </Typography>
        <Typography color="text.secondary" variant="body2">
          {t("mobileOperations.subtitle")}
        </Typography>
      </Stack>
      <Grid container spacing={1.25}>
        {destinations.map(({ key, to, icon: Icon, tone }) => (
          <Grid key={key} item xs={12} sm={6}>
            <Card variant="outlined" sx={{ height: "100%", borderRadius: 0 }}>
              <CardActionArea
                component={Link}
                to={to}
                sx={{
                  height: "100%",
                  minHeight: aurora ? 72 : { xs: 82, sm: 96 },
                  p: 0,
                }}
              >
                <CardContent
                  sx={{
                    alignItems: "center",
                    display: "flex",
                    gap: 1.25,
                    minHeight: "inherit",
                    p: 1.25,
                    "&:last-child": { pb: 1.25 },
                  }}
                >
                  <Box
                    data-theme-surface="control"
                    aria-hidden="true"
                    sx={{
                      alignItems: "center",
                      border: "1px solid",
                      borderColor: "divider",
                      color: aurora ? "primary.main" : tone,
                      bgcolor: aurora ? "action.selected" : undefined,
                      display: "flex",
                      flex: "0 0 auto",
                      ...(aurora && { border: 0 }),
                      height: 44,
                      justifyContent: "center",
                      width: 44,
                    }}
                  >
                    <Icon />
                  </Box>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography
                      component="h2"
                      variant="subtitle1"
                      sx={
                        aurora
                          ? { "&&&": { fontWeight: 700, fontSize: 17 } }
                          : undefined
                      }
                    >
                      {t(`mobileOperations.cards.${key}.title`)}
                    </Typography>
                    <Typography
                      color="text.secondary"
                      variant="body2"
                      sx={{
                        display: "-webkit-box",
                        WebkitBoxOrient: "vertical",
                        WebkitLineClamp: { xs: 1, sm: 2 },
                        overflow: "hidden",
                      }}
                    >
                      {t(`mobileOperations.cards.${key}.description`)}
                    </Typography>
                  </Box>
                  <ChevronRightRoundedIcon
                    aria-hidden="true"
                    color="disabled"
                  />
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
