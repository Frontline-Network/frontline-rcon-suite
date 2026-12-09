import { Box, Divider, Link, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { overviewSessions, lastSessionLabel } from './overview-data.mjs';

const missing = 'Nicht aufgezeichnet';
const numbers = new Intl.NumberFormat('de-DE');

function recordedNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function durationLabel(value) {
  const seconds = recordedNumber(value);
  if (seconds === null) return missing;
  if (seconds > 0 && seconds < 60) return 'Unter 1 Min.';
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${numbers.format(hours)} Std.${minutes % 60 ? ` ${minutes % 60} Min.` : ''}` : `${minutes} Min.`;
}

export default function PlayerHistory({ profile }) {
  const sessions = overviewSessions(profile);
  const visits = recordedNumber(profile.sessions_count);
  const ambiguousStarts = sessions.some(session => !session.started);
  const facts = [
    ['Gesamtspielzeit', durationLabel(profile.total_playtime_seconds)],
    ['Besuche', visits === null ? missing : numbers.format(visits)],
  ];

  return <Stack data-testid="player-history" gap={3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'player-history' }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 4, alignItems: 'start',
      '@container player-history (min-width: 900px)': { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' } }}>
      <Stack component="section" aria-labelledby="history-sessions-title" gap={2} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'history-sessions' }}>
        <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1.5} flexWrap="wrap">
          <Typography id="history-sessions-title" component="h3" variant="h6">Sitzungen</Typography>
          <Link component={RouterLink} to="../sessions" variant="body2" underline="hover" sx={{ minWidth: 0 }}>Sitzungen durchsuchen</Link>
        </Stack>
        <Stack direction="row" flexWrap="wrap" columnGap={2} rowGap={0.5}>
          <Typography variant="body2">{numbers.format(sessions.length)} {sessions.length === 1 ? 'Aufzeichnung im Profil' : 'Aufzeichnungen im Profil'}</Typography>
          {!!sessions.length && <Typography variant="caption" color="text.secondary">{ambiguousStarts ? 'In Erfassungsreihenfolge' : 'Neueste zuerst'}</Typography>}
        </Stack>
        {ambiguousStarts && <Typography variant="caption" color="text.secondary">
          Sitzungen ohne Zeitzone behalten ihre aufgezeichnete Uhrzeit. Reihenfolge und Dauer lassen sich nicht für alle Sitzungen eindeutig bestimmen.
        </Typography>}
        {sessions.length ? <>
          <Box aria-hidden="true" sx={{ display: 'none', gridTemplateColumns: 'minmax(0,.9fr) minmax(0,1.25fr) minmax(0,1fr)', columnGap: 2,
            '@container history-sessions (min-width: 680px)': { display: 'grid' } }}>
            <Typography variant="caption" color="text.secondary">Datum</Typography>
            <Typography variant="caption" color="text.secondary">Zeitraum</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>Dauer</Typography>
          </Box>
          <Box component="ol" aria-label="Aufgezeichnete Spielsitzungen" sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {sessions.map((session, index) => <Box component="li" key={session.id ?? `${session.start}-${index}`} sx={{ py: 2, borderTop: '1px solid', borderColor: 'divider', display: 'grid',
              gridTemplateColumns: 'minmax(0,1fr)', columnGap: 2, rowGap: 0.75,
              '@container history-sessions (min-width: 400px)': { gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' },
              '@container history-sessions (min-width: 680px)': { gridTemplateColumns: 'minmax(0,.9fr) minmax(0,1.25fr) minmax(0,1fr)', alignItems: 'baseline' } }}>
              <Typography fontWeight={600} sx={{ minWidth: 0 }}>{session.dateLabel}</Typography>
              <Box sx={{ minWidth: 0, '@container history-sessions (min-width: 400px)': { gridColumn: 1 },
                '@container history-sessions (min-width: 680px)': { gridColumn: 'auto' } }}>
                <Typography color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{session.startLabel}{session.endLabel ? ` – ${session.endLabel}` : ''}</Typography>
                {!session.endLabel && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Ende nicht aufgezeichnet</Typography>}
                {session.ambiguousTimezone && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Zeitzone unbekannt</Typography>}
              </Box>
              <Typography fontWeight={session.durationSeconds !== null ? 600 : 400} color={session.durationSeconds !== null ? 'text.primary' : 'text.secondary'}
                sx={{ minWidth: 0, overflowWrap: 'anywhere',
                  '@container history-sessions (min-width: 400px)': { textAlign: 'right', gridColumn: 2, gridRow: '1 / span 2' },
                  '@container history-sessions (min-width: 680px)': { gridColumn: 'auto', gridRow: 'auto' } }}>
                {session.durationSeconds !== null ? durationLabel(session.durationSeconds) : 'Dauer nicht bestimmbar'}
              </Typography>
            </Box>)}
          </Box>
        </> : <Stack gap={1} sx={{ py: 2 }}>
          <Typography component="h4" variant="h6">Keine Sitzungen im Profil</Typography>
          <Typography color="text.secondary">Dieses Spielerprofil enthält keine lesbaren Sitzungsaufzeichnungen. Weitere Einträge kannst du in der Sitzungssuche prüfen.</Typography>
        </Stack>}
      </Stack>
      <Stack component="aside" aria-labelledby="history-activity-title" gap={3} sx={{ minWidth: 0, borderTop: '1px solid', borderColor: 'divider', pt: 3,
        containerType: 'inline-size', containerName: 'history-facts',
        '@container player-history (min-width: 900px)': { borderTop: 0, pt: 0, borderLeft: '1px solid', borderColor: 'divider', pl: 4 } }}>
        <Typography id="history-activity-title" component="h3" variant="h6">Spielaktivität</Typography>
        <Box component="dl" aria-label="Spielhistorie im Überblick" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 3,
          '@container history-facts (min-width: 300px)': { gridTemplateColumns: 'repeat(2,minmax(0,1fr))' } }}>
          {facts.map(([label, value]) => <Box key={label} sx={{ minWidth: 0 }}>
            <Typography component="dt" color="text.secondary" sx={{ mb: 0.75 }}>{label}</Typography>
            <Typography component="dd" variant={value === missing ? 'body1' : 'h4'} color={value === missing ? 'text.secondary' : 'text.primary'} fontWeight={600}
              sx={{ m: 0, fontSize: value === missing ? '1.0625rem' : '2rem', lineHeight: 1.2, overflowWrap: 'anywhere' }}>{value}</Typography>
          </Box>)}
          <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Typography component="dt" color="text.secondary" sx={{ mb: 0.75 }}>{ambiguousStarts ? 'Zuletzt erfasste Sitzung' : 'Letzte aufgezeichnete Sitzung'}</Typography>
            <Typography component="dd" fontWeight={600} sx={{ m: 0 }}>{lastSessionLabel(sessions[0])}</Typography>
          </Box>
        </Box>
        <Typography variant="caption" color="text.secondary">Gesamtspielzeit und Besuche umfassen alle erfassten Sitzungen. Die Liste zeigt die mit diesem Profil geladenen Aufzeichnungen.</Typography>
        <Divider />
        <Stack gap={1}>
          <Link component={RouterLink} to="../logs" variant="body2" underline="hover" sx={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Protokolle öffnen</Link>
          <Typography variant="caption" color="text.secondary">Gespeicherte Serverereignisse zu diesem Spieler.</Typography>
        </Stack>
      </Stack>
    </Box>
  </Stack>;
}
