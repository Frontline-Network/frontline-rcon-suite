import useAuroraPhone from "@/hooks/useAuroraPhone";
import {PhoneMetrics} from "@/components/shared/PhoneControls";
import MobileDisclosure from "@/components/shared/MobileDisclosure";
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { copy, evidenceLocale } from './copy';
import { Box, Button, Divider, Link, Stack, TextField, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { overviewSessions, lastSessionLabel, filterRecordedSessions } from './overview-data.mjs';

const numbers = ({ format: value => new Intl.NumberFormat(evidenceLocale()).format(value) });

function recordedNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function durationLabel(value) {
  const seconds = recordedNumber(value);
  if (seconds === null) return copy('Nicht aufgezeichnet');
  if (seconds > 0 && seconds < 60) return copy("Unter 1 Min.");
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? copy("{{value0}} Std.{{value1}}", {value0: numbers.format(hours), value1: minutes % 60 ? copy(" {{value0}} Min.", {value0: minutes % 60}) : ''}) : copy("{{value0}} Min.", {value0: minutes});
}

export default function PlayerHistory({ profile }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [from, setFrom] = useState('');
  const [till, setTill] = useState('');
  const allSessions = overviewSessions(profile, { locale: evidenceLocale() });
  const sessions = overviewSessions({ ...profile, sessions: filterRecordedSessions(profile.sessions, { from, till }) }, { locale: evidenceLocale() });
  const visits = recordedNumber(profile.sessions_count);
  const ambiguousStarts = sessions.some(session => !session.started);
  const phone=useAuroraPhone();
  const facts = [
    [copy("Gesamtspielzeit"), durationLabel(profile.total_playtime_seconds)],
    [copy("Besuche"), visits === null ? copy('Nicht aufgezeichnet') : numbers.format(visits)],
  ];

  return <Stack data-testid="player-history" gap={phone?1.5:3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'player-history' }}>
      {phone&&<PhoneMetrics items={facts}/> }
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 4, alignItems: 'start',
      '@container player-history (min-width: 900px)': { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' } }}>
      <Stack component="section" aria-labelledby="history-sessions-title" gap={2} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'history-sessions' }}>
<MobileDisclosure sheet leading={phone?<Typography id="history-sessions-title" component="h3" variant="h6">{copy("Sitzungen")}</Typography>:null} active={Number(!!from)+Number(!!till)}>
{!phone&&<Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1.5} flexWrap="wrap">
          <Typography id="history-sessions-title" component="h3" variant="h6">{copy("Sitzungen")}</Typography>

        </Stack>}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2,minmax(0,1fr))' }, gap: 2 }}>
          <TextField type="number" label={t('records.playerDetails.sessionCount')} value={params.get('num_sessions') || 10} inputProps={{ min: 1, max: 1000 }}
            onChange={e => { const n = Number(e.target.value); if (Number.isInteger(n) && n >= 1 && n <= 1000) setParams(p => { p.set('num_sessions', String(n)); return p; }); }} />
          <TextField type="datetime-local" label={t('records.playerDetails.startDate')} value={from} onChange={e => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField type="datetime-local" label={t('records.playerDetails.endDate')} value={till} onChange={e => setTill(e.target.value)} InputLabelProps={{ shrink: true }} />
        </Box>
        </MobileDisclosure>
        {(from || till) && <Button onClick={() => { setFrom(''); setTill(''); }}>{copy('Filter zurücksetzen')}</Button>}
        <Stack direction="row" flexWrap="wrap" columnGap={2} rowGap={0.5}>
          <Typography variant="body2">{numbers.format(sessions.length)} {sessions.length === 1 ? copy("Aufzeichnung im Profil") : copy("Aufzeichnungen im Profil")}</Typography>
          {!!sessions.length && <Typography variant="caption" color="text.secondary">{ambiguousStarts ? copy("In Erfassungsreihenfolge") : copy("Neueste zuerst")}</Typography>}
        </Stack>
{(!phone||from||till)&&        <Typography variant="body2" data-testid="filtered-session-duration">{t('records.playerDetails.totalPlaytime')}: {durationLabel(sessions.reduce((total, entry) => total + (entry.durationSeconds || 0), 0))}{sessions.some(entry => entry.durationSeconds === null) ? ` · ${copy('Dauer nicht eindeutig')}` : ''}</Typography>}
        {!phone&&ambiguousStarts && <Typography variant="caption" color="text.secondary">{copy("Sitzungen ohne Zeitzone behalten ihre aufgezeichnete Uhrzeit. Reihenfolge und Dauer lassen sich nicht für alle Sitzungen eindeutig bestimmen.")}</Typography>}
        {sessions.length ? <>
          <Box aria-hidden="true" sx={{ display: 'none', gridTemplateColumns: 'minmax(0,.9fr) minmax(0,1.25fr) minmax(0,1fr)', columnGap: 2,
            '@container history-sessions (min-width: 680px)': { display: 'grid' } }}>
            <Typography variant="caption" color="text.secondary">{copy("Datum")}</Typography>
            <Typography variant="caption" color="text.secondary">{copy("Zeitraum")}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>{copy("Dauer")}</Typography>
          </Box>
          <Box component="ol" aria-label={copy("Aufgezeichnete Spielsitzungen")} sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {sessions.map((session, index) => <Box component="li" key={session.id ?? `${session.start}-${index}`} sx={{ py: 2, borderTop: '1px solid', borderColor: 'divider', display: 'grid',
              gridTemplateColumns: phone?'minmax(0,1fr) minmax(0,.65fr)':'minmax(0,1fr)', columnGap: 2, rowGap: 0.75,
              '@container history-sessions (min-width: 400px)': { gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' },
              '@container history-sessions (min-width: 680px)': { gridTemplateColumns: 'minmax(0,.9fr) minmax(0,1.25fr) minmax(0,1fr)', alignItems: 'baseline' } }}>
              <Typography fontWeight={600} sx={{ minWidth: 0 }}>{session.dateLabel}</Typography>
              <Box sx={{ minWidth:0,gridColumn:phone?1:undefined, '@container history-sessions (min-width: 400px)': { gridColumn: 1 },
                '@container history-sessions (min-width: 680px)': { gridColumn: 'auto' } }}>
                <Typography color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{session.startLabel}{session.endLabel ? ` – ${session.endLabel}` : ''}</Typography>
                {!session.endLabel && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{copy("Ende nicht aufgezeichnet")}</Typography>}
                {session.ambiguousTimezone && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{copy("Zeitzone unbekannt")}</Typography>}
              </Box>
              <Typography fontWeight={session.durationSeconds !== null ? 600 : 400} color={session.durationSeconds !== null ? 'text.primary' : 'text.secondary'}
                sx={{ minWidth:0,...(phone&&{gridColumn:2,gridRow:"1/3",textAlign:"right",alignSelf:"center"}), overflowWrap: 'anywhere',
                  '@container history-sessions (min-width: 400px)': { textAlign: 'right', gridColumn: 2, gridRow: '1 / span 2' },
                  '@container history-sessions (min-width: 680px)': { gridColumn: 'auto', gridRow: 'auto' } }}>
                {session.durationSeconds !== null ? durationLabel(session.durationSeconds) : copy("Dauer nicht bestimmbar")}
              </Typography>
            </Box>)}
          </Box>
        </> : <Stack gap={1} sx={{ py: 2 }}>
          <Typography component="h4" variant="h6">{copy("Keine Sitzungen im Profil")}</Typography>
          <Typography color="text.secondary">{copy("Dieses Spielerprofil enthält keine lesbaren Sitzungsaufzeichnungen. Weitere Einträge kannst du in der Sitzungssuche prüfen.")}</Typography>
        </Stack>}
      </Stack>
      <Stack component="aside" aria-labelledby="history-activity-title" gap={3} sx={{ minWidth: 0, borderTop: '1px solid', borderColor: 'divider', pt: 3,
        containerType: 'inline-size', containerName: 'history-facts',
        '@container player-history (min-width: 900px)': { borderTop: 0, pt: 0, borderLeft: '1px solid', borderColor: 'divider', pl: 4 } }}>
        <Typography id="history-activity-title" component="h3" variant="h6">{copy("Spielaktivität")}</Typography>
        <Box component="dl" aria-label={copy("Spielhistorie im Überblick")} sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 3,
          '@container history-facts (min-width: 300px)': { gridTemplateColumns: 'repeat(2,minmax(0,1fr))' } }}>
          {facts.map(([label, value]) => <Box key={label} sx={{ minWidth: 0 }}>
            <Typography component="dt" color="text.secondary" sx={{ mb: 0.75 }}>{label}</Typography>
            <Typography component="dd" variant={value === copy('Nicht aufgezeichnet') ? 'body1' : 'h4'} color={value === copy('Nicht aufgezeichnet') ? 'text.secondary' : 'text.primary'} fontWeight={600}
              sx={{ m: 0, fontSize: value === copy('Nicht aufgezeichnet') ? '1.0625rem' : '2rem', lineHeight: 1.2, overflowWrap: 'anywhere' }}>{value}</Typography>
          </Box>)}
          <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Typography component="dt" color="text.secondary" sx={{ mb: 0.75 }}>{ambiguousStarts ? copy("Zuletzt erfasste Sitzung") : copy("Letzte aufgezeichnete Sitzung")}</Typography>
            <Typography component="dd" fontWeight={600} sx={{ m: 0 }}>{lastSessionLabel(allSessions[0], { translate: copy })}</Typography>
          </Box>
        </Box>
        <Typography variant="caption" color="text.secondary">{copy("Gesamtspielzeit und Besuche umfassen alle erfassten Sitzungen. Die Liste zeigt die mit diesem Profil geladenen Aufzeichnungen.")}</Typography>
        <Divider />
        <Stack gap={1}>
          <Link component={RouterLink} to="../logs" variant="body2" underline="hover" sx={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{copy("Protokolle öffnen")}</Link>
          <Typography variant="caption" color="text.secondary">{copy("Gespeicherte Serverereignisse zu diesem Spieler.")}</Typography>
        </Stack>
      </Stack>
    </Box>
  </Stack>;
}
