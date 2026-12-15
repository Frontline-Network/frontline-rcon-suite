import useAuroraPhone from '@/hooks/useAuroraPhone';
import { PhoneSegments, phonePanel } from '@/components/shared/PhoneControls';
import PhoneSearch from '@/components/shared/PhoneSearch';
import { copy, evidenceLocale } from './copy';
import { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Divider, Link, Stack, TextField, Typography } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { SoldierCard, AccountCard } from '@/pages/records/players/[playerId]/[detail]/profile-details';
import LinkedAccounts from '@/components/player/profile/LinkedAccounts';
import FlagList from '@/components/player/profile/FlagList';
import VipList from '@/components/player/profile/VipList';
import WatchlistList from '@/components/player/profile/WatchlistList';
import CopyableText from '@/components/shared/CopyableText';
import { useGlobalStore } from '@/stores/global-state';
import { utcTime } from './utils.mjs';
import { formatRecordedNameDate } from './identity-data.mjs';

const accordionSx = { '&&': { bgcolor: 'transparent !important', border: '0 !important', borderRadius: 0, boxShadow: 'none' }, '&:before': { display: 'none' } };
const summarySx = { px: 0, minHeight: 44, '&.Mui-expanded': { minHeight: 44 }, '& .MuiAccordionSummary-content, & .MuiAccordionSummary-content.Mui-expanded': { my: 0, minWidth: 0 } };

function IdentitySection({ title, children, action }) {
  return <Stack component="section" gap={2} sx={{ minWidth: 0 }}>
    <Stack direction="row" justifyContent="space-between" alignItems="baseline" flexWrap="wrap" gap={1.5}>
      <Typography component="h3" variant="h6">{title}</Typography>
      {action}
    </Stack>
    {children}
  </Stack>;
}

export default function PlayerIdentity({ profile }) {
  const { t } = useTranslation();
  const serverNumber = useGlobalStore(state => state.serverState?.server_number);
  const names = Array.isArray(profile.names) ? profile.names : [];
  const phone = useAuroraPhone();
  const [section, setSection] = useState('soldier');
  const [nameSearch, setNameSearch] = useState('');
  const shownNames = names.filter(entry => entry.name?.toLocaleLowerCase().includes(nameSearch.trim().toLocaleLowerCase()));
  const vips = Array.isArray(profile.vips) ? profile.vips : [];
  const currentServer = serverNumber ?? profile.server_number;
  const vip = vips.find(entry => String(entry.server_number) === String(currentServer));
  const otherVips = vips.filter(entry => entry !== vip);
  const linkedAccounts = Array.isArray(profile.identity?.linked_accounts) ? profile.identity.linked_accounts : [];
  const flags = Array.isArray(profile.flags) ? profile.flags : [];
  const formatDate = value => Number.isFinite(utcTime(value)) ? dayjs(utcTime(value)).format('LLL') : copy("Nicht aufgezeichnet");
  const activity = [
    [copy("Profil angelegt"), formatDate(profile.created)],
    [copy("Letzte Namenserfassung"), formatRecordedNameDate(names[0]?.last_seen, { locale: evidenceLocale(), translate: copy })],
    [t('playerDrawer.summary.visits'), profile.sessions_count ?? copy("Nicht aufgezeichnet")],
    [t('playerDrawer.summary.playtime'), Number.isFinite(profile.total_playtime_seconds)
      ? `${Math.floor(profile.total_playtime_seconds / 3600)} ${t('playerDrawer.summary.hours')}` : copy("Nicht aufgezeichnet")],
  ];

  return <Stack data-testid="player-identity" gap={phone ? 1.5 : 3} sx={{ minWidth: 0, fontSize: '1.0625rem', containerType: 'inline-size', containerName: 'player-identity',
    '&& .copyable-text-icon-button': { width: 44, height: 44, minWidth: 44, minHeight: 44, flexShrink: 0, visibility: 'visible' },
    '&& .copyable-text-icon-button .MuiSvgIcon-root': { width: 18, height: 18 },
    '& .MuiCard-root': { p: 0, minWidth: 0, border: 0, borderRadius: 0, boxShadow: 'none', backgroundColor: 'transparent', containerType: 'inline-size', containerName: 'identity-source' },
    '& .MuiCardHeader-root': { p: 0, mb: 2, alignItems: 'flex-start' },
    '& .MuiCardHeader-content': { minWidth: 0 },
    '&& .MuiCardHeader-title': { fontSize: '1.5rem', lineHeight: 1.3 },
    '& .MuiCardHeader-title > .MuiStack-root': { fontSize: 'inherit', fontWeight: 650, lineHeight: 'inherit' },
    '&& .MuiCardHeader-subheader': { mt: 1, fontSize: '.875rem', lineHeight: 1.45, overflowWrap: 'anywhere', maxWidth: '75ch' },
    '& .MuiCardHeader-action': { m: 0, ml: 1 },
    '& .MuiCardContent-root, & .MuiCardContent-root:last-child': { p: 0 },
    '& .MuiList-root': { p: 0, minWidth: 0, width: '100%' },
    '&& .MuiList-root, && .MuiListItem-root, && .MuiListItem-root > .MuiBox-root, && .MuiListItem-root .MuiStack-root': { fontSize: '1.0625rem', lineHeight: 1.45 },
    '& .MuiListItem-root': { display: 'grid', gridTemplateColumns: '160px minmax(0,1fr)', gap: 2, alignItems: 'center', px: 0, py: 0.75,
      '& > .MuiBox-root': { minWidth: 0, overflowWrap: 'anywhere' },
      '& .MuiStack-root': { minWidth: 0, maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere', flexWrap: 'wrap' },
      '@container identity-source (max-width: 420px)': { gridTemplateColumns: 'minmax(0,.8fr) minmax(0,1.2fr)' },
      '@container identity-source (max-width: 300px)': { gridTemplateColumns: 'minmax(0,1fr)', rowGap: 0.5 },
    },
    ...(phone && {
      '&& .MuiCardHeader-title, & h3.MuiTypography-root': { fontSize: 18 },
      '&& .MuiCardHeader-subheader': { fontSize: 14 },
"&& .MuiListItem-root .MuiStack-root:has(button)":{width:"100%",justifyContent:"space-between"},
"&& .MuiListItem-root button, && dd button":{minHeight:44,minWidth:44},
"&& .MuiListItem-root > :last-child":{justifySelf:"stretch"},
      '&& .MuiListItem-root, && .MuiListItem-root > .MuiBox-root, && .MuiListItem-root .MuiStack-root': { fontSize: 15 },
      '&& .MuiListItem-root': { py: 0.75, minHeight:44, borderBottom: '1px solid', borderColor:'divider' },
    }),
  }}>
    {phone && <PhoneSegments label={copy("Identität")} value={section} onChange={setSection} options={[
      {value:'soldier',label:t('records.playerDetails.soldier')},
      {value:'account',label:t('records.playerDetails.account')},
    ]}/>}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 4, alignItems: 'start',
      '@container player-identity (min-width: 900px)': { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' } }}>
      <Stack gap={phone ? 1.5 : 3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'identity-main',
        ...(phone && { ...phonePanel, p:1.75, display: section === 'soldier' ? 'flex' : 'none' }) }}>
        {profile.soldier ? <SoldierCard profile={profile} record /> : <IdentitySection title={t('records.playerDetails.soldier')}>
          <Typography color="text.secondary">{copy("Keine Soldatendaten aufgezeichnet.")}</Typography>
        </IdentitySection>}
        <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: '160px minmax(0,1fr)', gap: 2, alignItems: 'center',
          '@container identity-main (max-width: 420px)': { gridTemplateColumns: 'minmax(0,1fr)', gap: 0.5 } }}>
          <Typography component="dt" color="text.secondary">{copy("Spieler-ID")}</Typography>
          <Box component="dd" sx={{ m: 0, minWidth: 0, overflowWrap: 'anywhere' }}>
            {profile.player_id ? <CopyableText text={profile.player_id} size={phone ? "0.875rem" : "1rem"}
              label={<Box component="span" sx={{ minWidth: 0, flex: '1 1 auto', overflowWrap: 'anywhere', ...(phone && { fontFamily:'monospace', fontSize: 'clamp(13px,3.55vw,15px)', textWrap:'balance' }) }}>{profile.player_id}</Box>}
              sx={{ minWidth: 0, maxWidth: '100%', width: phone?'100%':'fit-content',justifyContent:phone?'space-between':undefined, overflowWrap: 'anywhere' }} /> : copy("Nicht aufgezeichnet")}
          </Box>
        </Box>
        <Divider />
        <IdentitySection title={t('playerIdentity.linkedAccounts')}>
          {linkedAccounts.length ? <Box sx={{ minWidth: 0, '& > .MuiStack-root': { py: 0 },
            '&& .MuiChip-root': { height: 'auto', minHeight: 32 },
            '&& .MuiChip-label': { whiteSpace: 'normal', overflowWrap: 'anywhere', py: 0.5, fontSize: '1rem' },
          }}><LinkedAccounts player={profile} showLabel={false} showCurrent={false} /></Box>
            : <Typography color="text.secondary">{copy("Keine weiteren Spielkonten verknüpft.")}</Typography>}
        </IdentitySection>
        <Divider />
        <IdentitySection title={copy("Namenshistorie")}>
          <Typography variant="caption" color="text.secondary">{names.length.toLocaleString(evidenceLocale())} {names.length === 1 ? copy("Namenseintrag im Profil") : copy("Namenseinträge im Profil")}</Typography>
          {phone ? <PhoneSearch label={t('records.playerDetails.searchNames')} value={nameSearch} onChange={setNameSearch} />
            : <TextField label={t('records.playerDetails.searchNames')} value={nameSearch} onChange={e => setNameSearch(e.target.value)} size="small" />}
          {shownNames.length ? <Stack component="ul" divider={<Divider />} sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {shownNames.map((entry, index) => <Stack component="li" key={entry.id ?? `${entry.name}-${index}`} gap={0.5} sx={{ py: 1.5, minWidth: 0 }}>
              <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}><CopyableText text={entry.name} label={entry.name} position="end"
                sx={{ minWidth: 0, maxWidth: '100%', flexWrap: 'wrap', overflowWrap: 'anywhere', fontWeight: 600 }} /></Box>
              <Typography variant="caption" color="text.secondary">{copy("Zuletzt erfasst:")}{' '}{formatRecordedNameDate(entry.last_seen, { locale: evidenceLocale(), translate: copy })}</Typography>
            </Stack>)}
          </Stack> : <Typography color="text.secondary">{nameSearch ? copy("Keine passenden Einträge") : copy("Keine Namenseinträge im geladenen Profil.")}</Typography>}
        </IdentitySection>
        <Divider />
        <Accordion disableGutters sx={accordionSx}>
          <AccordionSummary expandIcon={<ExpandMore />} id={`identity-records-${profile.player_id}`} aria-controls={`identity-records-content-${profile.player_id}`} sx={summarySx}>
            <Typography component="h3" variant="h6">{copy("Erfassungsdaten")}</Typography>
          </AccordionSummary>
          <AccordionDetails sx={{ px: 0, pt: 2, pb: 0 }}>
            <Stack gap={2}>
              <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: '160px minmax(0,1fr)', gap: 2,
                '@container identity-main (max-width: 420px)': { gridTemplateColumns: 'minmax(0,1fr)', rowGap: 0.5, '& dd': { mb: 1.5 } } }}>
                {activity.map(([label, value]) => <Box key={label} sx={{ display: 'contents' }}>
                  <Typography component="dt" color="text.secondary">{label}</Typography><Typography component="dd" sx={{ m: 0 }}>{value}</Typography>
                </Box>)}
              </Box>
              <Typography variant="caption" color="text.secondary">{copy("Eine Namenserfassung ist kein Nachweis einer Spielsitzung.")}</Typography>
              <Link component={RouterLink} to="../history" variant="body2" underline="hover" sx={{ alignSelf: 'flex-start', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{copy("Spielhistorie öffnen")}</Link>
            </Stack>
          </AccordionDetails>
        </Accordion>
      </Stack>
      <Stack component="aside" aria-label={copy("Konto und Community")} gap={phone ? 1.5 : 3} sx={{ minWidth: 0, borderTop: '1px solid', borderColor: 'divider', pt: 3,
        ...(phone && { ...phonePanel, p:1.75, pt:1.75, display: section === 'account' ? 'flex' : 'none' }),
        '@container player-identity (min-width: 900px)': { borderTop: 0, pt: 0, borderLeft: '1px solid', borderColor: 'divider', pl: 4 } }}>
        {profile.account ? <AccountCard profile={profile} record /> : <IdentitySection title={t('records.playerDetails.account')}>
          <Typography color="text.secondary">{copy("Keine Kontodaten aufgezeichnet.")}</Typography>
        </IdentitySection>}
        <Divider />
        <IdentitySection title={t('playerDrawer.summary.vipStatus')}>
          <Box sx={{ minWidth: 0, overflowWrap: 'anywhere', '& .MuiStack-root': { minWidth: 0, flexWrap: 'wrap', rowGap: 1 } }}><VipList vip={vip} otherVips={otherVips} /></Box>
        </IdentitySection>
        <Divider />
        <IdentitySection title={t('playerDrawer.summary.flags')} action={<FlagList player={profile} flags={[]} />}>
          {flags.length ? <Box sx={{ minWidth: 0, '& .MuiStack-root': { minWidth: 0, flexWrap: 'wrap', rowGap: 1 } }}><FlagList player={profile} flags={flags} showAdd={false} /></Box>
            : <Typography color="text.secondary">{t('actions.noFlags')}</Typography>}
          {flags.filter(flag => flag.comment).map((flag, index) => <Typography key={`${flag.flag}-${index}`} color="text.secondary">{flag.comment}</Typography>)}
        </IdentitySection>
        {profile.watchlist && <><Divider /><IdentitySection title={t('playerDrawer.summary.watchlist')}><WatchlistList watchlist={profile.watchlist} /></IdentitySection></>}
      </Stack>
    </Box>
  </Stack>;
}
