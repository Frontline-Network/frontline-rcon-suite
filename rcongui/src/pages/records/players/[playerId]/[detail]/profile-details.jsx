import MobileDisclosure from "@/components/shared/MobileDisclosure";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { copy } from '@/features/player-evidence/copy';
import PlayerLanguageProfile from '@/features/player-language/Profile';
import { useAuth } from '@/hooks/useAuth';
import { allowed } from '@/features/player-language/api';
import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Divider,
  IconButton,
  List,
  ListItem,
  Stack,
  Grid2 as Grid,
} from "@mui/material";
import { useOutletContext } from "react-router-dom";
import EditIcon from "@mui/icons-material/Edit";
import { useEditSoldierModal } from "@/hooks/useEditSoldierModal";
import MilitaryTechIcon from "@mui/icons-material/MilitaryTech";
import CopyableText from "@/components/shared/CopyableText";
import { useEditAccountModal } from "@/hooks/useEditAccountModal";
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import { CountryFlag } from "@/components/shared/CountryFlag";
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import PlatformChip from "@/components/player/profile/Platform";
import LevelChip from "@/components/player/profile/Level";
import { useTranslation } from "react-i18next";

const ProfileDetails = () => {
  const { profile } = useOutletContext();
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  if (phone) return (
    <Stack gap={1.25} sx={{
      "& .MuiCard-root": { p: 0, border: 0, boxShadow: "none", bgcolor: "transparent" },
      "& .MuiCardHeader-root": { px: 1, py: 1, alignItems: "center" },
      "& .MuiCardHeader-action": { m: 0 },
      "& .MuiCardHeader-title": { display: "none" },
      "& .MuiCardContent-root, & .MuiList-root": { p: "0 !important" },
      "& .MuiListItem-root": {
        gap: 1, px: 1, minHeight: 46, borderBottom: "1px solid", borderColor: "divider",
        "& > *": { minWidth: 0, overflowWrap: "anywhere" },
      },
    }}>
      {profile.soldier && (
        <MobileDisclosure label={t("records.playerDetails.soldier")} icon={<MilitaryTechIcon />}>
          <SoldierCard profile={profile} record />
        </MobileDisclosure>
      )}
      {profile.account && (
        <MobileDisclosure label={t("records.playerDetails.account")} icon={<AccountCircleIcon />}>
          <AccountCard profile={profile} record showLanguage={false} />
        </MobileDisclosure>
      )}
    </Stack>
  );

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 6 }}>
        <SoldierCard profile={profile} />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <AccountCard profile={profile} />
      </Grid>
    </Grid>
  );
};

export const SoldierCard = ({ profile, record = false }) => {
  const { t } = useTranslation();
  const { soldier } = profile;
  const compactSoldier = useAuroraPhone() && record;
  const { permissions } = useAuth();
  const { openModal: editSoldier, modal: soldierEditForm } =
    useEditSoldierModal(profile.player_id, soldier);

  if (!soldier) return null

  return (
    <>
      <Card>
        <CardHeader
          titleTypographyProps={record ? { component: 'h3' } : undefined}
          title={
            <Stack direction={"row"} gap={1} alignItems={"center"} fontSize={"1rem"}>
              <MilitaryTechIcon sx={{ width: "1rem", height: "1rem" }} />
              {compactSoldier && soldier.name
                ? soldier.name
                : t("records.playerDetails.soldier")}
            </Stack>
          }
          subheader={
            compactSoldier
              ? null
              : t("records.playerDetails.soldierDescription")
          }
          action={
            allowed(permissions, "can_edit_player_soldier") && (
              <IconButton
                aria-label={t("playerEditor.soldier.title")}
                onClick={editSoldier}
                size={"small"}
              >
                <EditIcon sx={{ width: "1rem", height: "1rem" }} />
              </IconButton>
            )
          }
        />
        <CardContent sx={{ display: "flex" }}>
          <List sx={{ flexGrow: 1, "& > *": {} }}>
            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t("records.playerDetails.name")}:
              </Box>
              <Box>
                <CopyableText
                  text={soldier["name"]}
                  label={soldier["name"]}
                  position={record ? 'end' : 'start'}
                />
              </Box>
            </ListItem>
            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t("records.playerDetails.clanTag")}:
              </Box>
              <Box>{soldier["clan_tag"] || (record ? copy('Nicht aufgezeichnet') : '')}</Box>
            </ListItem>
            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t("records.playerDetails.level")}:
              </Box>
              <Box><LevelChip level={soldier["level"]} /></Box>
            </ListItem>
            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t("records.playerDetails.platform")}:
              </Box>
              <Box><PlatformChip platform={soldier["platform"]} player={profile} playerId={profile.player_id} /></Box>
            </ListItem>
          </List>
        </CardContent>
      </Card>
      {soldierEditForm}
    </>
  );
};

export const AccountCard = ({ profile, record = false, showLanguage = true }) => {
  const { t } = useTranslation();
  const { account } = profile;
  const { permissions } = useAuth();
  const { openModal: editSoldier, modal: accountEditForm } =
    useEditAccountModal(profile.player_id, account);

  if (!account) return null

  return (
    <>
      <Card>
        <CardHeader
          titleTypographyProps={record ? { component: 'h3' } : undefined}
          title={
            <Stack direction={"row"} gap={1} alignItems={"center"} fontSize={"1rem"}>
              <AccountCircleIcon sx={{ width: "1rem", height: "1rem" }} />
              {t("records.playerDetails.account")}
            </Stack>
          }
          subheader={t("records.playerDetails.accountDescription")}
          action={allowed(permissions, "can_edit_player_account") &&
            <IconButton
              aria-label={t("playerEditor.account.title")}
              onClick={editSoldier}
              size={"small"}
            >
              <EditIcon sx={{ width: "1rem", height: "1rem" }} />
            </IconButton>
          }
        />
        <CardContent sx={{ display: "flex" }}>
          <List sx={{ flexGrow: 1 }}>
            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t("records.playerDetails.name")}:
              </Box>
              <Box>
                {account["name"] ? (<CopyableText
                  text={account["name"]}
                  label={account["name"]}
                  position={record ? 'end' : 'start'}
                />) : "-"}
              </Box>
            </ListItem>
            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t("records.playerDetails.country")}:
              </Box>
              <Box>{account["country"]
                ? <><CountryFlag country={account["country"]} /> {account["country"]}</>
                : "-"
              }</Box>
            </ListItem>

            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t('playerEditor.account.discordId')}:
              </Box>
              <Box>
                {account["discord_id"] ? (<CopyableText
                  text={account["discord_id"]}
                  label={account["discord_id"]}
                  position={record ? 'end' : 'start'}
                />) : "-"}
              </Box>
            </ListItem>
            <ListItem sx={{ display: "flex", justifyContent: "space-between" }}>
              <Box sx={{ color: (theme) => theme.palette.text.secondary }}>
                {t("records.playerDetails.membership")}:
              </Box>
              <Box>{record ? (account.is_member === true ? copy('Mitglied') : account.is_member === false ? copy('Kein Mitglied') : copy('Nicht aufgezeichnet'))
                : account["is_member"] ? <CheckCircleIcon style={{color: "green"}} /> : <CancelIcon style={{color: "red"}} />}</Box>
            </ListItem>
          </List>
        </CardContent>
      </Card>
      {showLanguage && <PlayerLanguageProfile playerId={profile.player_id} />}
      {accountEditForm}
    </>
  );
};

export default ProfileDetails;
