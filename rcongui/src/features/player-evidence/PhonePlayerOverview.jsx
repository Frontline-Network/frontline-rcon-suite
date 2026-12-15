import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Stack,
  Typography,
} from "@mui/material";
import {
  ChatBubbleOutline,
  ChevronRightRounded,
  Fingerprint,
  FolderOutlined,
  FormatListBulleted,
  HistoryRounded,
  ImageOutlined,
  ScheduleRounded,
  VisibilityOutlined,
  VisibilityOffOutlined,
  StickyNote2Outlined,
} from "@mui/icons-material";
import MobileSheet from "@/components/shared/MobileSheet";
import { PhoneRow, phonePanel } from "@/components/shared/PhoneControls";
import PlayerInitials from "@/components/shared/PlayerInitials";
import PlayerIdentifiers from "@/components/player/profile/Identifiers";
import PlatformChip from "@/components/player/profile/Platform";
import CountryChip from "@/components/player/profile/Country";
import LevelChip from "@/components/player/profile/Level";
import LinksChip from "@/components/player/profile/Links";
import PlayerProfileStatusTags from "@/components/player/profile/StatusTags";
import { ActionButton } from "@/features/player-action/ActionMenu";
import {
  messageAction,
  watchAction,
  removeWatchAction,
} from "@/features/player-action/actions";
import { getPlatformLabel } from "@/constants/platforms";
import {
  formatRoleLabel,
  formatSquadLabel,
} from "@/pages/views/live/player-display-labels";
import { copy } from "./copy";

export function PhonePlayerCard({
  profile,
  player,
  facts,
  language,
  country,
  editAccount,
}) {
  const { t } = useTranslation();
  const [accountOpen, setAccountOpen] = useState(false);
  const {
    recipient,
    avatar,
    level,
    clanTag,
    platform,
    online,
    isVip,
    isWatched,
    isBanned,
    isBlacklisted,
  } = player;
  const playerId = profile.player_id;
  const identity = [
    platform && getPlatformLabel(platform),
    level ? t("views.table.level") + " " + level : null,
    clanTag,
  ].filter(Boolean);
  const assignment = [
    online?.unit_name && formatSquadLabel(online.unit_name),
    online?.role && formatRoleLabel(t, online.role),
  ].filter(Boolean);
  const status = online ? "success.light" : "text.secondary";
  const member = profile.account?.is_member;
  const details = [
    [copy("Spielname"), profile.soldier?.name || profile.names?.[0]?.name],
    [copy("Kontoname"), profile.account?.name],
    [t("playerLanguages.language"), language],
    [copy("Land"), country],
    [
      copy("Mitgliedschaft"),
      member === true
        ? copy("Mitglied")
        : member === false
        ? copy("Keine Mitgliedschaft erfasst")
        : null,
    ],
    ...(facts?.slice(2) ?? []),
  ].filter(([, value]) => value);
  return (
    <>
      <Box sx={{ ...phonePanel, p: 1.5, overflowWrap: "anywhere" }}>
        <ButtonBase
          type="button"
          aria-haspopup="dialog"
          aria-expanded={accountOpen}
          aria-label={copy("Spieler & Konto") + " · " + player.name}
          onClick={() => setAccountOpen(true)}
          sx={{
            width: "100%",
            gap: 1.5,
            textAlign: "left",
            borderRadius: "12px",
          }}
        >
          <PlayerInitials player={recipient} src={avatar} large />
          <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
            <Stack
              component="span"
              direction="row"
              gap={0.75}
              alignItems="center"
              sx={{ fontSize: 14, fontWeight: 600, color: status }}
            >
              <Box
                component="span"
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  bgcolor: "currentColor",
                }}
              />
              {t(online ? "common.online" : "common.offline")}
            </Stack>
            <Box
              component="span"
              sx={{
                display: "block",
                fontWeight: 650,
                mt: 0.25,
                fontSize: 16,
                lineHeight: 1.4,
              }}
            >
              {identity.join(" · ") || copy("Spieler & Konto")}
            </Box>
            <Box
              component="span"
              sx={{
                display: "block",
                color: "text.secondary",
                fontSize: 14,
                lineHeight: 1.4,
              }}
            >
              {assignment.join(" · ") ||
                [language, country].filter(Boolean).join(" · ")}
            </Box>
          </Box>
          <ChevronRightRounded color="primary" />
        </ButtonBase>
        {(isVip || isWatched || isBanned || isBlacklisted) && (
          <PlayerProfileStatusTags
            isVip={isVip}
            isWatched={isWatched}
            isBlacklisted={isBlacklisted}
            isBanned={isBanned}
          />
        )}
        {facts && (
          <Box
            component="dl"
            sx={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1fr) minmax(0,1.35fr)",
              gap: 1,
              m: 0,
              mt: isVip || isWatched || isBanned || isBlacklisted ? 0.25 : 1.5,
              pt: 1.25,
              borderTop: "1px solid",
              borderColor: "divider",
            }}
          >
            {[facts[1], facts[0]].map(([label, value]) => (
              <Box
                key={label}
                sx={{
                  minWidth: 0,
                  textAlign: "center",
                  "& + &": { borderLeft: "1px solid", borderColor: "divider" },
                }}
              >
                <Typography
                  component="dt"
                  sx={{ color: "text.secondary", fontSize: 14 }}
                >
                  {label}
                </Typography>
                <Typography
                  component="dd"
                  sx={{
                    m: 0,
                    mt: 0.25,
                    fontWeight: 700,
                    fontSize: "clamp(16px,4.8vw,20px)",
                  }}
                >
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
        <Stack
          direction="row"
          flexWrap="wrap"
          gap={1}
          sx={{
            mt: 1.5,
            "& > span": { flex: "1 1 148px", minWidth: 0, display: "flex" },
            "& button": {
              width: "100%",
              minWidth: 0,
              minHeight: 48,
              fontSize: 15,
              overflowWrap: "normal",
              lineHeight: 1.25,
              px: 1,
            },
          }}
        >
          {online && (
            <ActionButton
              recipients={recipient}
              variant="contained"
              sx={{
                "&&": {
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  fontWeight: 650,
                },
              }}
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
            icon={isWatched ? VisibilityOffOutlined : VisibilityOutlined}
          />
        </Stack>
      </Box>
      <MobileSheet
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title={copy("Spieler & Konto")}
      >
        <Stack gap={2} sx={{ px: 1, pb: 1 }}>
          <Typography
            sx={{ fontSize: 19, fontWeight: 700, overflowWrap: "anywhere" }}
          >
            {player.name}
          </Typography>
          <PlayerIdentifiers
            player={recipient}
            platform={platform}
            variant="compact"
          />
          <Stack
            direction="row"
            flexWrap="wrap"
            gap={1}
            sx={{
              alignItems: "center",
              "& .MuiChip-root, & button": {
                minHeight: 44,
                borderRadius: "10px !important",
              },
            }}
          >
            <LevelChip
              level={level}
              playerId={playerId}
              currentSoldierData={profile.soldier}
            />
            <PlatformChip
              platform={platform}
              player={recipient}
              playerId={playerId}
              currentSoldierData={profile.soldier}
            />
            <CountryChip
              country={player.country}
              playerId={playerId}
              currentAccountData={profile.account}
            />
            <LinksChip playerId={playerId} />
          </Stack>
          <Box component="dl" sx={{ m: 0 }}>
            {details.map(([label, value]) => (
              <Box
                key={label}
                sx={{
                  display: "flex",
                  gap: 1,
                  justifyContent: "space-between",
                  alignItems: "center",
                  minHeight: 46,
                  py: 0.75,
                  borderTop: "1px solid",
                  borderColor: "divider",
                  flexWrap: "wrap",
                }}
              >
                <Typography
                  component="dt"
                  color="text.secondary"
                  sx={{ fontSize: 14 }}
                >
                  {label}
                </Typography>
                <Typography
                  component="dd"
                  sx={{
                    minWidth: 0,
                    ml: "auto",
                    textAlign: "right",
                    overflowWrap: "anywhere",
                    fontWeight: 600,
                  }}
                >
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>
          {editAccount && (
            <Button
              variant="outlined"
              sx={{ minHeight: 48 }}
              onClick={() => {
                setAccountOpen(false);
                editAccount();
              }}
            >
              {copy("Spielersprache ändern")}
            </Button>
          )}
        </Stack>
      </MobileSheet>
    </>
  );
}

export default function PhonePlayerOverview({
  profile,
  player,
  facts,
  language,
  country,
  editAccount,
  accountDialog,
  latestNote,
  notesError,
  canReadNotes,
  openCount,
  evidenceCount,
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const sections = [
    [
      "cases",
      copy("Vorfälle"),
      FolderOutlined,
      openCount == null
        ? null
        : t("mobileLive.openCases", { count: openCount }),
    ],
    ["evidence", copy("Beweise"), ImageOutlined, evidenceCount],
    ["activity", copy("Moderationsverlauf"), HistoryRounded],
    ["history", copy("Spielhistorie"), ScheduleRounded],
    ["logs", copy("Protokolle"), FormatListBulleted],
    ["identity", copy("Identität"), Fingerprint],
  ];
  return (
    <Stack data-testid="player-overview" gap={1.5} sx={{ minWidth: 0 }}>
      <PhonePlayerCard
        key={profile.player_id}
        profile={profile}
        player={player}
        facts={facts}
        language={language}
        country={country}
        editAccount={editAccount}
      />
      {notesError && (
        <Alert severity="warning">
          {copy("Die Spielernotizen sind derzeit nicht verfügbar.")}
        </Alert>
      )}
      {latestNote && canReadNotes && (
        <PhoneRow
          icon={<StickyNote2Outlined color="primary" />}
          title={copy("Adminnotiz")}
          detail={
            <Box
              component="span"
              sx={{
                display: "-webkit-box",
                WebkitBoxOrient: "vertical",
                WebkitLineClamp: 2,
                overflow: "hidden",
              }}
            >
              {latestNote.content}
            </Box>
          }
          sx={{ ...phonePanel, px: 1.5 }}
          onClick={() => navigate("activity?source=notes")}
        />
      )}
      <Box
        sx={{
          ...phonePanel,
          px: 1.5,
          "& > button:last-child": { borderBottom: 0 },
        }}
      >
        {sections.map(([path, label, Icon, detail]) => (
          <PhoneRow
            key={path}
            title={label}
            icon={<Icon color="primary" sx={{ fontSize: 22 }} />}
            end={
              detail != null ? (
                <Box
                  component="span"
                  sx={{
                    color:
                      path === "cases" && openCount > 0
                        ? "primary.light"
                        : "text.secondary",
                    fontSize: 14,
                    maxWidth: "50%",
                    px: 1,
                    py: 0.25,
                    borderRadius: "8px",
                    bgcolor: "action.hover",
                    textAlign: "right",
                  }}
                >
                  {detail}
                </Box>
              ) : null
            }
            onClick={() => navigate(path)}
          />
        ))}
      </Box>
      {accountDialog}
    </Stack>
  );
}
