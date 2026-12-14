import MobileHeading from "@/components/shared/MobileHeading";
import PlayerInitials from "@/components/shared/PlayerInitials";
import {
  formatRoleLabel,
  formatSquadLabel,
} from "@/pages/views/live/player-display-labels";
import { PhoneRow, PhoneMetrics } from "@/components/shared/PhoneControls";
import { ActionButton } from "@/features/player-action/ActionMenu";
import {
  messageAction,
  watchAction,
  removeWatchAction,
} from "@/features/player-action/actions";
import {
  ChatBubbleOutline,
  VisibilityOutlined,
  Fingerprint,
  History,
  FolderOutlined,
  ImageOutlined,
  FormatListBulleted,
  ManageAccountsOutlined,
} from "@mui/icons-material";
import { Box, Stack } from "@mui/material";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import { lazy, Suspense, useMemo, useState } from "react";
import {
  Tabs,
  Tab,
  CardContent,
  Divider,
  Typography,
  useMediaQuery,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import {
  useLoaderData,
  useSubmit,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ProfileContainer,
  MainContent,
  SummaryCard,
  DetailCard,
} from "./styled";
import PlayerProfileSummary from "@/components/player/profile/Summary";
import PlayerProfileHeader from "@/components/player/profile/Header";
import { generatePlayerActions } from "@/features/player-action/actions";
import PlayerProfileStatusTags from "@/components/player/profile/StatusTags";
import { useGlobalStore } from "@/stores/global-state";
import ProfileActions from "@/components/player/profile/Actions";
import { copy } from "@/features/player-evidence/copy";
import { useTranslation } from "react-i18next";
import LinkedAccounts from "@/components/player/profile/LinkedAccounts";
const PlayerLanguageProfile = lazy(() =>
  import("@/features/player-language/Profile")
);

const DETAIL_LINKS = [
  { path: "", label: "records.playerDetails.profile" },
  { path: "actions", label: "records.playerDetails.actions" },
  { path: "messages", label: "playerDrawer.tabs.messages" },
  { path: "sessions", label: "records.playerDetails.sessions" },
  { path: "names", label: "records.playerDetails.names" },
  { path: "comments", label: "records.playerDetails.comments" },
  { path: "logs", label: "records.playerDetails.logs" },
];

export default function PlayerProfilePage() {
  const { t } = useTranslation();
  const { profile, evidenceCapabilities } = useLoaderData();
  const modern = evidenceCapabilities?.enabled;
  const detailLinks = modern
    ? [
        { path: "", label: "Übersicht" },
        { path: "cases", label: "Vorfälle" },
        { path: "evidence", label: "Beweise" },
        { path: "activity", label: "Moderationsverlauf" },
        { path: "history", label: "Spielhistorie" },
        { path: "logs", label: "Protokolle" },
        { path: "identity", label: "Identität" },
      ]
    : DETAIL_LINKS;
  const [languageOpen, setLanguageOpen] = useState(false);
  const submit = useSubmit();
  const location = useLocation();
  const navigate = useNavigate();
  const phone = useAuroraPhone();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));

  const onlinePlayers = useGlobalStore((state) => state.onlinePlayers) ?? [];
  const server = useGlobalStore((state) => state.serverState);
  const profileVips = profile?.vips ?? [];
  const profileNames = profile?.names ?? [];
  const profileSoldier = profile?.soldier ?? {};
  const thisOnlinePlayer = useMemo(
    () =>
      onlinePlayers.find((player) => player.player_id === profile.player_id),
    [onlinePlayers, profile.player_id]
  );

  const playerVip = profileVips.find(
    (vip) => vip.server_number === server?.server_number
  );
  const isVip = thisOnlinePlayer?.is_vip || playerVip;
  const isWatched = profile?.watchlist && profile?.watchlist?.is_watched;
  const isBlacklisted = profile?.is_blacklisted;
  const isBanned = profile?.is_banned;
  const actionList = generatePlayerActions({
    multiAction: false,
    onlineAction: !!thisOnlinePlayer,
  });
  const name =
    profile?.account?.name ??
    profileNames[0]?.name ??
    profileSoldier.name ??
    "???";
  const avatar = profile?.steaminfo?.profile?.avatar;
  const country =
    profile?.country ??
    profile?.account?.country ??
    profile?.steaminfo?.country;
  const level = thisOnlinePlayer?.level ?? profile?.soldier?.level ?? 0;
  const clanTag = thisOnlinePlayer?.clan_tag ?? profile?.soldier?.clan_tag;
  const platform = thisOnlinePlayer?.platform ?? profile?.soldier?.platform;

  const getActiveTab = () => {
    const path = location.pathname.split("/").pop();
    const aliases = modern
      ? {
          actions: "activity",
          messages: "activity",
          comments: "activity",
          sessions: "history",
          names: "identity",
        }
      : {};
    let activeTab = detailLinks.findIndex(
      (link) => link.path === (aliases[path] || path)
    );
    if (path === profile.player_id) {
      activeTab = 0;
    }
    return activeTab < 0 ? 0 : activeTab;
  };

  const handleTabChange = (event, newValue) => {
    navigate(detailLinks[newValue].path, { replace: true });
  };

  const active = getActiveTab();
  const links = detailLinks.map((link, value) => ({
    value,
    label: modern ? copy(link.label) : t(link.label),
  }));
  const recipient = thisOnlinePlayer
    ? { ...thisOnlinePlayer, profile }
    : { ...profile, name };
  return (
    <ProfileContainer
      className="wardogs-player-profile"
      sx={phone ? { bgcolor: "transparent" } : undefined}
    >
      {phone ? (
        <Stack gap={1.5} sx={{ mb: active ? 0 : 2 }}>
          <MobileHeading
            title={active ? links[active].label : name}
            trailing={
              <Stack direction="row">
                <MobileSectionPicker
                  compact
                  label={t("records.playerDetails.sections")}
                  value={active}
                  options={links}
                  onSelect={(index) => handleTabChange(null, index)}
                />
                <ProfileActions player={profile} actions={actionList} />
              </Stack>
            }
          />
          {!active && (
            <>
              <Stack direction="row" gap={1.5} alignItems="center">
                <PlayerInitials large player={recipient} />
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ fontSize: 17, fontWeight: 700 }}>
                    {[
                      thisOnlinePlayer?.unit_name &&
                        formatSquadLabel(thisOnlinePlayer.unit_name),
                      thisOnlinePlayer?.role
                        ? formatRoleLabel(t, thisOnlinePlayer.role)
                        : platform,
                      clanTag,
                    ]
                      .filter(Boolean)
                      .join(" · ") || name}
                  </Box>
                  <Box sx={{ color: "text.secondary", fontSize: 15 }}>
                    {thisOnlinePlayer && (
                      <Box component="span" color="success.main">
                        ● {t("views.live.online")} ·{" "}
                      </Box>
                    )}
                    {t("views.table.level")} {level}
                  </Box>
                </Box>
              </Stack>
              <PlayerProfileStatusTags
                isVip={isVip}
                isWatched={isWatched}
                isBlacklisted={isBlacklisted}
                isBanned={isBanned}
              />
              <Stack
                direction="row"
                gap={1}
                sx={{ "& button": { flex: 1, minWidth: 0 } }}
              >
                {thisOnlinePlayer && (
                  <ActionButton
                    recipients={recipient}
                    variant="outlined"
                    action={messageAction}
                    label={t("mobileLive.messages")}
                    icon={ChatBubbleOutline}
                  />
                )}
                <ActionButton
                  recipients={recipient}
                  variant="outlined"
                  action={isWatched ? removeWatchAction : watchAction}
                  label={t(
                    isWatched ? "actions.removeWatch.name" : "mobileLive.watch"
                  )}
                  icon={VisibilityOutlined}
                />
              </Stack>
              <PhoneMetrics
                items={[
                  [t("mobileLive.sessions"), profile.sessions_count],
                  [
                    t("records.playerDetails.totalPlaytime"),
                    profile.total_playtime_seconds == null
                      ? null
                      : Math.round(profile.total_playtime_seconds / 3600) +
                        " h",
                  ],
                ]}
              />
              <Box>
                {links.slice(1).map(({ label, value }) => (
                  <PhoneRow
                    key={value}
                    title={label}
                    onClick={() => handleTabChange(null, value)}
                    icon={
                      {
                        identity: <Fingerprint />,
                        cases: <FolderOutlined />,
                        activity: <History />,
                        history: <ManageAccountsOutlined />,
                        evidence: <ImageOutlined />,
                      }[detailLinks[value].path] || <FormatListBulleted />
                    }
                  />
                ))}
              </Box>
            </>
          )}
        </Stack>
      ) : (
        <SummaryCard
          component="section"
          elevation={0}
          variant="outlined"
          sx={{ mb: { xs: 1.5, lg: 2 }, borderRadius: 0 }}
        >
          <CardContent sx={{ "&:last-child": { pb: 2 } }}>
            <PlayerProfileHeader
              player={
                thisOnlinePlayer ? { ...thisOnlinePlayer, profile } : profile
              }
              isOnline={!!thisOnlinePlayer}
              ActionList={() => (
                <ProfileActions player={profile} actions={actionList} />
              )}
              avatar={avatar}
              name={name}
              country={country}
              level={level}
              clanTag={clanTag}
              platform={platform}
            />
            <Divider sx={{ mt: 1.25 }} />
            <PlayerProfileStatusTags
              isVip={isVip}
              isWatched={isWatched}
              isBlacklisted={isBlacklisted}
              isBanned={isBanned}
            />
          </CardContent>
        </SummaryCard>
      )}
      <MainContent
        data-profile-body={phone || undefined}
        className={modern ? "player-case-grid" : "wardogs-profile-grid"}
        sx={modern ? { display: "block", width: "100%", minWidth: 0 } : {}}
      >
        <SummaryCard
          component="section"
          elevation={0}
          variant="outlined"
          sx={{
            order: { xs: 2, lg: 1 },
            borderRadius: 0,
            ...(modern ? { display: "none" } : {}),
          }}
        >
          <CardContent>
            <Typography component="h2" variant="h6" sx={{ mb: 1.5 }}>
              {t("records.playerDetails.caseSummary")}
            </Typography>
            <LinkedAccounts player={profile} />
            <Accordion
              expanded={languageOpen}
              onChange={(_, value) => setLanguageOpen(value)}
              disableGutters
            >
              <AccordionSummary>
                {t("playerLanguages.playerProfile")}
              </AccordionSummary>
              <AccordionDetails>
                {languageOpen && (
                  <Suspense fallback={null}>
                    <PlayerLanguageProfile playerId={profile.player_id} />
                  </Suspense>
                )}
              </AccordionDetails>
            </Accordion>
            <Divider />
            <PlayerProfileSummary
              player={profile}
              country={profile.country}
              firstSeen={profile.created}
              lastSeen={profileNames[0]?.last_seen}
              sessionCount={profile.sessions_count}
              flags={profile.flags}
              totalPlaytime={profile.total_playtime_seconds}
              vip={profileVips.find(
                (vip) => vip.server_number === profile.server_number
              )}
              otherVips={profileVips.filter(
                (vip) =>
                  vip.server_number !==
                  (thisOnlinePlayer?.vip?.server_number ?? -1)
              )}
              names={profileNames}
              watchlist={profile.watchlist}
            />
          </CardContent>
        </SummaryCard>

        <DetailCard
          component="section"
          elevation={0}
          variant="outlined"
          sx={{
            order: { xs: 1, lg: 2 },
            borderRadius: modern ? 2 : 0,
            ...(modern
              ? { width: "100%", minWidth: 0, gridColumn: "1 / -1" }
              : {}),
          }}
        >
          <CardContent
            sx={
              phone
                ? { p: "0 !important" }
                : modern
                ? {
                    p: { xs: 2, md: 3, xl: 4 },
                    "&:last-child": { pb: { xs: 2, md: 3, xl: 4 } },
                  }
                : {}
            }
          >
            {!phone && (
              <Tabs
                value={getActiveTab()}
                onChange={handleTabChange}
                variant={compact || modern ? "scrollable" : "standard"}
                scrollButtons={compact || modern ? "auto" : false}
                allowScrollButtonsMobile
                aria-label={t("records.playerDetails.sections")}
                sx={{ mb: { xs: 2, md: 3 } }}
              >
                {detailLinks.map((link) => (
                  <Tab
                    key={link.path}
                    label={modern ? copy(link.label) : t(link.label)}
                  />
                ))}
              </Tabs>
            )}
            <Outlet context={{ profile, submit, evidenceCapabilities }} />
            {phone && (
              <Box sx={{ mt: 2 }}>
                <PlayerProfileHeader
                  player={recipient}
                  isOnline={!!thisOnlinePlayer}
                  ActionList={() => null}
                  avatar={avatar}
                  name={name}
                  country={country}
                  level={level}
                  clanTag={clanTag}
                  platform={platform}
                />
              </Box>
            )}
          </CardContent>
        </DetailCard>
      </MainContent>
    </ProfileContainer>
  );
}
