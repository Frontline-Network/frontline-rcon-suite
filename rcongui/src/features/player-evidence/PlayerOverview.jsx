import { copy, evidenceLocale } from './copy';
import { Alert, Box, Chip, Divider, Link, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import LinkedAccounts from '@/components/player/profile/LinkedAccounts';
import FlagList from '@/components/player/profile/FlagList';
import { useGlobalStore } from '@/stores/global-state';
import { statuses } from './utils.mjs';
import { overviewSessions, lastSessionLabel } from './overview-data.mjs';
import { getActiveBanStatus } from '@/pages/views/live/active-ban';

const numberFormat = ({ format: value => new Intl.NumberFormat(evidenceLocale()).format(value) });

// Database timestamps without an offset are UTC, just like their offset-bearing counterparts.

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

function vipDescription(vip) {
  if (!vip) return copy("Kein VIP-Eintrag");
  if (vip.not_created_by_crcon) return copy("VIP · Ablauf nicht aufgezeichnet");
  if (vip.expiration === null) return copy("VIP · unbefristet");
  const expiration = recordedDate(vip.expiration);
  if (!expiration) return copy("VIP · Ablauf nicht aufgezeichnet");
  return `${expiration.getTime() > Date.now() ? copy("Bis") : copy("Abgelaufen am")} ${expiration.toLocaleDateString(evidenceLocale(), { dateStyle: 'medium' })}`;
}

export default function PlayerOverview({ profile, cases = [], caseLoading = false, caseError = null }) {
  const currentServer = useGlobalStore(state => state.serverState?.server_number);
  const serverNumber = currentServer ?? profile.server_number;
  const sessions = overviewSessions(profile, { locale: evidenceLocale() });
  const visits = recordedNumber(profile.sessions_count);
  const vip = serverNumber === undefined || serverNumber === null ? null
    : (profile.vips || []).find(entry => String(entry.server_number) === String(serverNumber));
  const language = languageName(profile.account?.lang || profile.language || profile.lang);
  const country = countryName(profile.country || profile.account?.country || profile.steaminfo?.country);
  const linkedAccounts = profile.identity?.linked_accounts;
  const flags = Array.isArray(profile.flags) ? profile.flags : [];
  const notes = (Array.isArray(profile.comments) ? profile.comments : [])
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
  const hasAdminDetails = latestNote || flags.length > 0 || watched || isBanned || isBlacklisted;
  const recordedCases = (Array.isArray(cases) ? cases : []).slice()
    .sort((a, b) => (recordedDate(b.updated_at)?.getTime() || 0) - (recordedDate(a.updated_at)?.getTime() || 0));
  const facts = [
    [copy("Gesamtspielzeit"), playtime(profile.total_playtime_seconds), true],
    [copy("Besuche"), visits === null ? copy('Nicht aufgezeichnet') : numberFormat.format(visits), true],
    [sessions.some(session => !session.started) ? copy("Zuletzt erfasste Sitzung") : copy("Letzte Sitzung"), lastSessionLabel(sessions[0], { translate: copy })],
    [copy("Erste Erfassung"), recordedDate(profile.created)?.toLocaleDateString(evidenceLocale(), { dateStyle: 'medium' }) || copy('Nicht aufgezeichnet'), false, true],
  ];
  const hasAdministration = hasAdminDetails || recordedCases.length > 0;

  return <Stack data-testid="player-overview" gap={3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'player-overview',
    '& .MuiTypography-body2': { fontSize: '1.0625rem', lineHeight: 1.4 },
    '& .MuiTypography-h6': { fontSize: '1.5rem', lineHeight: 1.25 } }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 3, alignItems: 'start',
      '@container player-overview (min-width: 820px)': { gridTemplateColumns: 'minmax(0, 1.45fr) minmax(0, 1fr)', columnGap: 4 } }}>
      <Box component="section" sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'overview-activity' }}>
        <SectionHeading title={copy("Spielaktivität")} />
        <Box component="dl" aria-label={copy("Spielaktivität im Überblick")} sx={{ m: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 3, rowGap: 2.5,
          '@container player-overview (max-width: 260px)': { gridTemplateColumns: 'minmax(0,1fr)' } }}>
          {facts.map(([label, value, prominent, quiet]) => <Box key={label} sx={{ minWidth: 0,
            ...(!prominent ? { '@container player-overview (max-width: 260px)': { gridColumn: '1 / -1' } } : {}) }}>
            <Typography component="dt" variant="body2" color="text.secondary" sx={{ mb: .5 }}>{label}</Typography>
            <Typography component="dd" variant={prominent ? 'h5' : 'body1'} fontWeight={prominent ? 700 : 600}
              color={quiet ? 'text.secondary' : 'text.primary'} sx={{ m: 0, lineHeight: prominent ? 1.15 : 1.25, fontSize: prominent ? '2rem' : '1.25rem', overflowWrap: 'anywhere',
                ...(prominent ? { '@container player-overview (max-width: 300px)': { fontSize: '1.75rem' } } : {}) }}>{value}</Typography>
          </Box>)}
        </Box>
        <Divider sx={{ my: 3 }} />
        <SectionHeading title={sessions.some(session => !session.started) ? copy("Erfasste Sitzungen") : copy("Letzte Sitzungen")} to="history" linkLabel={copy("Spielhistorie")} component="h3" />
        {sessions.length ? <Stack divider={<Divider />}>
          {sessions.slice(0, 3).map((session, index) => {
            const duration = session.durationSeconds === null ? null : playtime(session.durationSeconds);
            return <Box key={session.id ?? `${session.start}-${index}`} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', columnGap: 2, rowGap: 0.5,
              py: 1.25, '&:first-of-type': { pt: 0 },
              '@container overview-activity (min-width: 520px)': { gridTemplateColumns: 'minmax(0,.85fr) minmax(0,1fr) minmax(0,1.4fr)', alignItems: 'baseline' },
              '@container overview-activity (max-width: 260px)': { gridTemplateColumns: 'minmax(0,1fr)' } }}>
              <Typography variant="body2" fontWeight={600} sx={{ minWidth: 0 }}>{session.dateLabel}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ minWidth: 0, overflowWrap: 'anywhere', gridColumn: 1,
                '@container overview-activity (min-width: 520px)': { gridColumn: 'auto' } }}>{session.startLabel}{session.endLabel ? ` – ${session.endLabel}` : ''}
                {session.ambiguousTimezone && <Typography component="span" variant="caption" display="block">{copy("Zeitzone unbekannt")}</Typography>}</Typography>
              <Typography variant="body2" fontWeight={duration ? 600 : 400} color={duration ? 'text.primary' : 'text.secondary'} sx={{ minWidth: 0, overflowWrap: 'anywhere', textAlign: 'right', gridColumn: 2, gridRow: '1 / span 2',
                '@container overview-activity (min-width: 520px)': { gridColumn: 'auto', gridRow: 'auto' },
                '@container overview-activity (max-width: 260px)': { gridColumn: 1, gridRow: 'auto', textAlign: 'left' } }}>{duration || (session.endLabel ? copy("Dauer nicht eindeutig") : copy("Ende nicht aufgezeichnet"))}</Typography>
            </Box>;
          })}
        </Stack> : <Typography variant="body2" color="text.secondary">{copy("Keine Spielsitzungen aufgezeichnet.")}</Typography>}
      </Box>
      <Box component="section" sx={{ minWidth: 0,
        '@container player-overview (min-width: 820px)': { borderLeft: '1px solid', borderColor: 'divider', pl: 4, alignSelf: 'stretch' } }}>
        <SectionHeading title={copy("Community & Konten")} />
        <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0,.8fr) minmax(0,1.2fr)', columnGap: 2, rowGap: 1.5,
          '@container player-overview (min-width: 820px)': { gridTemplateColumns: 'max-content minmax(0,1fr)' },
          '@container player-overview (max-width: 260px)': { gridTemplateColumns: 'minmax(0,1fr)', rowGap: .5, '& dd': { mb: 1.5 } } }}>
          <CommunityRow label={serverNumber === undefined || serverNumber === null ? 'VIP' : copy("VIP · Server {{value0}}", {value0: serverNumber})}>
            {serverNumber === undefined || serverNumber === null ? copy("Server nicht aufgezeichnet") : vipDescription(vip)}
          </CommunityRow>
          {typeof profile.account?.is_member === 'boolean' && <CommunityRow label={copy("Mitgliedschaft")}>{profile.account.is_member ? copy("Mitglied") : copy("Keine Mitgliedschaft erfasst")}</CommunityRow>}
          {language && <CommunityRow label={copy("Kontosprache")}>{language}</CommunityRow>}
          {country && <CommunityRow label={copy("Land")}>{country}</CommunityRow>}
          <Typography component="dt" variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere',
            '@container player-overview (max-width: 340px)': { gridColumn: '1 / -1' } }}>{linkedAccounts?.length === 1 ? copy("Verknüpftes Konto") : copy("Verknüpfte Konten")}</Typography>
          <Box component="dd" sx={{ m: 0, minWidth: 0, '& > .MuiStack-root': { py: 0 },
            '@container player-overview (max-width: 340px)': { gridColumn: '1 / -1' },
            '@container player-overview (min-width: 261px) and (max-width: 340px)': { mt: -1 },
            '& .MuiChip-root': { height: 32, maxHeight: '32px !important', '& .MuiChip-label': { fontSize: '1rem', px: 1.25 } } }}>
            {Array.isArray(linkedAccounts) && linkedAccounts.length
              ? <LinkedAccounts player={profile} showLabel={false} showCurrent={false} />
              : <Typography variant="body2" color="text.secondary">{copy("Nicht verknüpft")}</Typography>}
          </Box>
        </Box>
        <Link component={RouterLink} to="identity" variant="body2" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, mt: 2 }}>{copy("Identität")}</Link>
      </Box>
    </Box>
    <Divider />
    <Box component="section">
      {hasAdministration && <SectionHeading title={latestNote && !flags.length && !watched && !isBanned && !isBlacklisted ? copy("Adminnotiz") : copy("Administrative Hinweise")} />}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 3,
        ...(hasAdminDetails ? { '@container player-overview (min-width: 800px)': { gridTemplateColumns: 'minmax(0,1.25fr) minmax(0,1fr)', columnGap: 4 } } : {}) }}>
      {hasAdminDetails && <Box sx={{ minWidth: 0 }}>
        <Stack gap={2}>
          {(isBanned || isBlacklisted || watched) && <Stack gap={1}>
            <Stack direction="row" gap={1} flexWrap="wrap">
              {isBanned && <Chip size="small" color="error" variant="outlined" label={copy("Gesperrt")} />}
              {isBlacklisted && <Chip size="small" color="warning" variant="outlined" label={copy("Sperrlisteneintrag")} />}
              {watched && <Chip size="small" color="warning" variant="outlined" label={copy("Auf der Beobachtungsliste")} />}
            </Stack>
            {watched && profile.watchlist.reason && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{profile.watchlist.reason}</Typography>}
          </Stack>}
          {flags.length > 0 && <Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>{copy("Markierungen")}</Typography>
            <FlagList player={profile} flags={flags} showAdd={false} />
            {flags.filter(flag => flag.comment).map((flag, index) => <Typography key={`${flag.flag}-${index}`} variant="body2" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>{flag.comment}</Typography>)}
          </Box>}
          {latestNote && <Box>
            <Typography variant="body2" fontWeight={600} sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxWidth: '70ch' }}>{latestNote.content}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{latestNote.by || copy("Autor nicht aufgezeichnet")} · {dateTime(latestNote.creation_time)}</Typography>
          </Box>}
        </Stack>
      </Box>}
    <Box aria-label={copy("Dokumentierte Vorfälle")} sx={{ minWidth: 0, ...(!recordedCases.length && !caseError && !caseLoading ? { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5 } : {}) }}>
      {caseError ? <Alert severity="warning">{copy("Die dokumentierten Vorfälle konnten nicht geladen werden.")}</Alert>
        : caseLoading ? <Typography role="status" variant="body2" color="text.secondary">{copy("Vorfälle werden geladen …")}</Typography>
          : recordedCases.length ? <>
            <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 1 }}><Typography variant="body2" color="text.secondary">{copy("Dokumentierte Vorfälle")}</Typography>
              <Link component={RouterLink} to="cases" variant="body2" underline="hover">{copy("Alle Vorfälle")}</Link></Stack>
            <Stack divider={<Divider />}>
              {recordedCases.slice(0, 2).map(incident => <Stack key={incident.id} direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1} sx={{ py: 1.5, '&:first-of-type': { pt: 0 } }}>
                <Box sx={{ minWidth: 0 }}>
                  <Link component={RouterLink} to={`cases?case=${encodeURIComponent(incident.id)}`} variant="body2" underline="hover" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{incident.case_details?.title || incident.reason || copy("Dokumentierter Vorfall")}</Link>
                  <Typography variant="body2" color="text.secondary">{copy("Aktualisiert")}{' '}{dateTime(incident.updated_at)}</Typography>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>{copy(statuses[incident.status]) || copy("Status nicht aufgezeichnet")}</Typography>
              </Stack>)}
            </Stack>
          </> : <Typography variant="body2" color="text.secondary">{copy("Keine Vorfälle dokumentiert.")}</Typography>}
      <Link component={RouterLink} to="activity" variant="body2" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, mt: hasAdministration ? 1 : 0 }}>{copy("Moderationsverlauf")}</Link>
    </Box>
      </Box>
    </Box>
  </Stack>;
}
