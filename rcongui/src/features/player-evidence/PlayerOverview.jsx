import PhonePlayerOverview from './PhonePlayerOverview';
import { usePlayerLanguage } from '@/features/player-language/usePlayerLanguage';
import { usePlayerNotes } from './usePlayerNotes';
import VipList from '@/components/player/profile/VipList';
import WatchlistList from '@/components/player/profile/WatchlistList';
import { formatRecordedNameDate } from './identity-data.mjs';
import { useTranslation } from 'react-i18next';
import { copy, evidenceLocale } from './copy';
import { Alert, Box, Button, Chip, Divider, Link, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import LinkedAccounts from '@/components/player/profile/LinkedAccounts';
import FlagList from '@/components/player/profile/FlagList';
import { useGlobalStore } from '@/stores/global-state';
import { statuses } from './utils.mjs';
import { overviewSessions, lastSessionLabel } from './overview-data.mjs';
import { useAuth } from '@/hooks/useAuth';
import { useEditAccountModal } from '@/hooks/useEditAccountModal';
import { getActiveBanStatus } from '@/pages/views/live/active-ban';

const numberFormat = ({ format: value => new Intl.NumberFormat(evidenceLocale()).format(value) });

// Database timestamps without an offset are UTC, just like their offset-bearing counterparts.
function recordedDate(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const timestamp = value.trim().replace(' ', 'T');
  const normalized = /^\d{4}-\d{2}-\d{2}T/.test(timestamp) && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)
    ? `${timestamp}Z`
    : timestamp;
  const date = new Date(normalized);
  return Number.isFinite(date.getTime()) ? date : null;
}

function dateTime(value) {
  const date = value instanceof Date ? value : recordedDate(value);
  return date ? date.toLocaleString(evidenceLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : copy('Nicht aufgezeichnet');
}

function recordedNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function playtime(value) {
  const seconds = recordedNumber(value);
  if (seconds === null) return copy('Nicht aufgezeichnet');
  if (seconds > 0 && seconds < 60) return copy("Unter 1 Min.");
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? copy("{{value0}} Std.{{value1}}", {value0: numberFormat.format(hours), value1: minutes % 60 ? copy(" {{value0}} Min.", {value0: minutes % 60}) : ''}) : copy("{{value0}} Min.", {value0: minutes});
}

function SectionHeading({ title, to, linkLabel, component = 'h2' }) {
  return <Stack direction="row" justifyContent="space-between" alignItems="baseline" flexWrap="wrap" gap={1.5} sx={{ mb: 2, '& > *': { minWidth: 0 } }}>
    <Typography component={component} variant="h6">{title}</Typography>
    {to && <Link component={RouterLink} to={to} variant="body2" underline="hover" sx={{ flexShrink: 0 }}>{linkLabel}</Link>}
  </Stack>;
}

function CommunityRow({ label, children }) {
  return <Box sx={{ display: 'contents' }}>
    <Typography component="dt" variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{label}</Typography>
    <Typography component="dd" variant="body2" fontWeight={600} sx={{ m: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
  </Box>;
}

function languageName(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try { return new Intl.DisplayNames([evidenceLocale()], { type: 'language' }).of(value) || value; }
  catch { return value; }
}

function countryName(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try { return new Intl.DisplayNames([evidenceLocale()], { type: 'region' }).of(value.toUpperCase()) || value; }
  catch { return value; }
}


export default function PlayerOverview({ profile, phonePlayer, cases = [], caseLoading = false, caseError = null }) {
  const { permissions } = useAuth();
  const canEditAccount = !!permissions?.is_superuser || !!permissions?.permissions?.some(p => p.permission === 'can_edit_player_account');
  const canReadLogs = !!permissions?.is_superuser || !!permissions?.permissions?.some(p => p.permission === 'can_view_historical_logs');
  const { openModal: editAccount, modal: accountDialog } = useEditAccountModal(profile.player_id, profile.account);
  const playerNotes = usePlayerNotes(profile.player_id);
  const { t } = useTranslation();
  const currentServer = useGlobalStore(state => state.serverState?.server_number);
  const serverNumber = currentServer ?? profile.server_number;
  const sessions = overviewSessions(profile, { locale: evidenceLocale() });
  const visits = recordedNumber(profile.sessions_count);
  const vip = serverNumber === undefined || serverNumber === null ? null
    : (profile.vips || []).find(entry => String(entry.server_number) === String(serverNumber));
  const playerLanguage = usePlayerLanguage(profile.player_id);
  const language = playerLanguage.data?.language === 'de+en' ? t('playerLanguages.bilingual') : languageName(playerLanguage.data?.language);
  const country = countryName(profile.country || profile.account?.country || profile.steaminfo?.country);
  const linkedAccounts = profile.identity?.linked_accounts;
  const flags = Array.isArray(profile.flags) ? profile.flags : [];
  const notes = playerNotes.data.slice()
    .filter(note => typeof note.content === 'string' && note.content.trim())
    .sort((a, b) => (recordedDate(b.creation_time)?.getTime() || 0) - (recordedDate(a.creation_time)?.getTime() || 0));
  const latestNote = notes[0];
  const watched = profile.watchlist?.is_watched;
  const restrictions = getActiveBanStatus({ player_id: profile.player_id, profile }, profile.bans || []);
  const isBanned = !!profile.is_banned || restrictions.details.some(detail => detail.type === 'gameServer' && detail.scope === 'direct');
  const isBlacklisted = typeof profile.is_blacklisted === 'boolean' ? profile.is_blacklisted
    : restrictions.details.some(detail => detail.type === 'blacklist' && detail.scope === 'direct' && (
      detail.record?.blacklist?.servers === null || (serverNumber !== undefined && serverNumber !== null &&
        Array.isArray(detail.record?.blacklist?.servers) && detail.record.blacklist.servers.some(number => String(number) === String(serverNumber)))
    ));
  const recordedCases = (Array.isArray(cases) ? cases : []).slice()
    .sort((a, b) => (recordedDate(b.updated_at)?.getTime() || 0) - (recordedDate(a.updated_at)?.getTime() || 0));
  const facts = [
    [copy("Gesamtspielzeit"), playtime(profile.total_playtime_seconds), true],
    [copy("Besuche"), visits === null ? copy('Nicht aufgezeichnet') : numberFormat.format(visits), true],
    [sessions.some(session => !session.started) ? copy("Zuletzt erfasste Sitzung") : copy("Letzte Sitzung"), lastSessionLabel(sessions[0], { translate: copy })],
    [copy("Erste Erfassung"), dateTime(profile.created), false, true],
  ];
  const openCases = recordedCases.filter(c => ['new', 'claimed'].includes(c.status));
  const priorityCases = [...openCases, ...recordedCases.filter(c => !['new', 'claimed'].includes(c.status))];

  if (phonePlayer) return <PhonePlayerOverview
    profile={profile} player={{ ...phonePlayer, isBanned, isBlacklisted }}
    facts={facts} language={language} country={country} editAccount={canEditAccount ? editAccount : null}
    accountDialog={accountDialog} latestNote={latestNote} notesError={playerNotes.error} canReadNotes={playerNotes.canRead}
    openCount={caseLoading || caseError ? null : openCases.length}
    evidenceCount={caseLoading || caseError ? null : recordedCases.reduce((count, item) => count + (item.evidence?.length ?? 0), 0)}
  />;

  const definitionSx = { m: 0, display: 'grid', gridTemplateColumns: 'minmax(0,.8fr) minmax(0,1.2fr)', gap: 1.25,
    '@container player-overview (max-width: 380px)': { gridTemplateColumns: 'minmax(0,1fr)', rowGap: .5, '& dd': { mb: 1 } } };
  return <Stack data-testid="player-overview" gap={3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'player-overview' }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 3,
      '@container player-overview (min-width: 640px)': { gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' } }}>
      <Stack component="section" aria-label={copy("Spieler & Konto")} gap={2} sx={{ minWidth: 0 }}>
        <SectionHeading title={copy("Spieler & Konto")} to="identity" linkLabel={copy("Alle Kontodaten")} />
        <Box component="dl" sx={definitionSx}>
          <CommunityRow label={copy("Spielname")}>{profile.soldier?.name || profile.names?.[0]?.name || copy('Nicht aufgezeichnet')}</CommunityRow>
          <CommunityRow label={copy("Kontoname")}>{profile.account?.name || copy('Nicht aufgezeichnet')}</CommunityRow>
          {profile.soldier?.clan_tag && <CommunityRow label={copy("Clan-Tag")}>{profile.soldier.clan_tag}</CommunityRow>}
          <CommunityRow label={t('playerLanguages.language')}>{language || copy('Nicht aufgezeichnet')}</CommunityRow>
          {country && <CommunityRow label={copy("Land")}>{country}</CommunityRow>}
          <CommunityRow label={copy("Mitgliedschaft")}>{profile.account?.is_member === true ? copy("Mitglied") : profile.account?.is_member === false ? copy("Keine Mitgliedschaft erfasst") : copy('Nicht aufgezeichnet')}</CommunityRow>

        </Box>
        <Box component="section" aria-label={t('playerDrawer.summary.vipStatus')} sx={{ minWidth: 0, '& .MuiStack-root': { flexWrap: 'wrap', rowGap: 1 } }}>
          <Typography component="h3" variant="subtitle2" sx={{ mb: 1 }}>{t('playerDrawer.summary.vipStatus')}</Typography>
          <VipList vip={vip} otherVips={(profile.vips || []).filter(entry => entry !== vip)} />
        </Box>
        <Stack direction="row" flexWrap="wrap" gap={1}>
          {canEditAccount && <Button variant="outlined" onClick={editAccount} sx={{ minHeight: 44 }}>{copy('Spielersprache ändern')}</Button>}
          {canReadLogs && <Button component={RouterLink} to="logs" sx={{ minHeight: 44 }}>{copy("Protokolle öffnen")}</Button>}
        </Stack>
        {Array.isArray(linkedAccounts) && linkedAccounts.length > 0 && <Box sx={{ minWidth: 0, '& .MuiStack-root': { flexWrap: 'wrap' } }}>
          <Typography variant="body2" color="text.secondary">{copy("Verknüpfte Konten")}</Typography>
          <LinkedAccounts player={profile} showLabel={false} showCurrent={false} />
        </Box>}
      </Stack>
      <Stack component="section" aria-label={copy("Moderationsstatus")} gap={2} sx={{ minWidth: 0,
        '@container player-overview (min-width: 640px)': { borderLeft: '1px solid', borderColor: 'divider', pl: 3 } }}>
        <SectionHeading title={copy("Moderationsstatus")} to="activity" linkLabel={copy("Moderationsverlauf")} />
        <Stack direction="row" flexWrap="wrap" gap={1}>
          {isBanned && <Chip size="small" color="error" variant="outlined" label={copy("Gesperrt")} />}
          {isBlacklisted && <Chip size="small" color="warning" variant="outlined" label={copy("Sperrlisteneintrag")} />}
          {watched && <Chip size="small" color="warning" variant="outlined" label={copy("Auf der Beobachtungsliste")} />}
          {profile.live_bans_available !== false && !isBanned && !isBlacklisted && !watched && <Typography variant="body2" color="text.secondary">{copy("Keine aktiven Einschränkungen")}</Typography>}
        </Stack>
        {profile.watchlist && <Box component="section" aria-label={t('playerDrawer.summary.watchlist')} sx={{ overflowWrap: 'anywhere' }}>
          <Typography component="h3" variant="subtitle2" sx={{ mb: 1 }}>{t('playerDrawer.summary.watchlist')}</Typography>
          <WatchlistList watchlist={profile.watchlist} />
        </Box>}
        <Box component="section" aria-label={t('playerDrawer.summary.flags')}>
          <Typography component="h3" variant="subtitle2" sx={{ mb: 1 }}>{t('playerDrawer.summary.flags')}</Typography>
          <Box sx={{ '& .MuiStack-root': { flexWrap: 'wrap', rowGap: 1 } }}><FlagList player={profile} flags={flags} /></Box>
          {flags.filter(flag => flag.comment).map((flag, index) => <Typography key={index} variant="body2" sx={{ overflowWrap: 'anywhere' }}>{flag.comment}</Typography>)}
        </Box>
        {playerNotes.error && <Alert severity="warning">{copy('Die Spielernotizen sind derzeit nicht verfügbar.')}</Alert>}
        {latestNote && <Box><Typography component="h3" variant="subtitle2">{copy("Adminnotiz")}</Typography>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{latestNote.content}</Typography>
          <Typography variant="caption" color="text.secondary">{latestNote.by || copy("Autor nicht aufgezeichnet")} · {dateTime(latestNote.creation_time)}</Typography>
        </Box>}
        <Box aria-label={copy("Dokumentierte Vorfälle")}>
          {caseError ? <Alert severity="warning">{copy("Die dokumentierten Vorfälle konnten nicht geladen werden.")}</Alert>
            : caseLoading ? <Typography role="status">{copy("Vorfälle werden geladen …")}</Typography>
              : <><Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 1 }}>
                <Typography component="h3" variant="subtitle2">{copy("Offene Vorfälle")}: {numberFormat.format(openCases.length)}</Typography>
                <Link component={RouterLink} to="cases">{copy("Alle Vorfälle")}</Link></Stack>
                {priorityCases.length ? <Stack divider={<Divider />}>
                  {priorityCases.slice(0, 2).map(incident => <Box key={incident.id} sx={{ py: 1 }}>
                    <Link component={RouterLink} to={`cases?case=${encodeURIComponent(incident.id)}`} sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{incident.case_details?.title || incident.reason || copy("Dokumentierter Vorfall")}</Link>
                    <Typography variant="caption" color="text.secondary" display="block">{copy(statuses[incident.status])} · {dateTime(incident.updated_at)}</Typography>
                  </Box>)}
                </Stack> : <Typography variant="body2" color="text.secondary">{copy("Keine Vorfälle dokumentiert.")}</Typography>}
              </>}
        </Box>
        <Stack direction="row" flexWrap="wrap" gap={2}>
          <Link component={RouterLink} to="activity?source=notes" sx={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{copy("Spielernotizen öffnen")}</Link>
          <Link component={RouterLink} to="activity?source=messages" sx={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>{copy("Nachrichten öffnen")}</Link>
        </Stack>
      </Stack>
    </Box>
    <Divider />
    <Box component="section">
      <SectionHeading title={copy("Spielaktivität")} to="history" linkLabel={copy("Spielhistorie")} />
      <Box component="dl" aria-label={copy("Spielaktivität im Überblick")} sx={{ m: 0, display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 2,
        '@container player-overview (min-width: 720px)': { gridTemplateColumns: 'repeat(4,minmax(0,1fr))' },
        '@container player-overview (max-width: 260px)': { gridTemplateColumns: 'minmax(0,1fr)' } }}>
        {facts.map(([label, value]) => <Box key={label} sx={{ minWidth: 0 }}><Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
          <Typography component="dd" fontWeight={600} sx={{ m: 0, mt: .5, overflowWrap: 'anywhere' }}>{value}</Typography></Box>)}
      </Box>
      <Typography component="h3" variant="subtitle2" sx={{ mt: 2 }}>{sessions.some(session => !session.started) ? copy("Erfasste Sitzungen") : copy("Letzte Sitzungen")}</Typography>
      {sessions.length ? <Stack divider={<Divider />}>
        {sessions.slice(0, 3).map((session, index) => <Stack key={session.id ?? index} direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={.5} sx={{ py: 1 }}>
          <Typography variant="body2">{session.dateLabel} · {session.startLabel}{session.endLabel ? ` – ${session.endLabel}` : ''}{session.ambiguousTimezone ? ` · ${copy("Zeitzone unbekannt")}` : ''}</Typography>
          <Typography variant="body2" color="text.secondary">{session.durationSeconds !== null ? playtime(session.durationSeconds) : session.endLabel ? copy("Dauer nicht eindeutig") : copy("Ende nicht aufgezeichnet")}</Typography>
        </Stack>)}
      </Stack> : <Typography variant="body2" color="text.secondary">{copy("Keine Spielsitzungen aufgezeichnet.")}</Typography>}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        {copy('Letzte Namenserfassung')}: {formatRecordedNameDate(profile.names?.[0]?.last_seen, { locale: evidenceLocale(), translate: copy })}
      </Typography>
      <Typography variant="caption" color="text.secondary">{copy('Eine Namenserfassung ist kein Nachweis einer Spielsitzung.')}</Typography>
    </Box>
    {accountDialog}
  </Stack>;
}
