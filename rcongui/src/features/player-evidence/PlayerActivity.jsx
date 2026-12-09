import { copy, evidenceLocale, evidenceLabels } from './copy';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Divider, Link, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useGlobalStore } from '@/stores/global-state';
import { cmd } from '@/utils/fetchUtils';
import { buildPlayerActivity, filterPlayerActivity } from './activity-data.mjs';
import { recordMenuListSx } from './layout';

const kinds = evidenceLabels({ actions: 'Maßnahmen', messages: 'Nachrichten', notes: 'Spielernotizen', cases: 'Fallchronik' });
const pageSize = 25;
const countLabel = count => `${count.toLocaleString(evidenceLocale())} ${count === 1 ? copy("Eintrag") : copy("Einträge")}`;

export default function PlayerActivity({ profile, cases = [], caseLoading = false, caseError = null }) {
  const { permissions } = useAuth();
  const server = useGlobalStore(state => state.serverState?.server_number);
  const canReadNotes = !!permissions?.is_superuser || !!permissions?.permissions?.some(permission => permission.permission === 'can_view_player_comments');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [visible, setVisible] = useState(pageSize);
  // Real profiles do not include comments. Use the same dedicated source in
  // production and Mirage rather than relying on demo-only profile fields.
  // Real profiles do not include comments. Use the same dedicated source in
  // production and Mirage rather than relying on demo-only profile fields.
  const notes = useQuery({
    queryKey: ['player', 'comments', profile.player_id, server],
    enabled: canReadNotes && !!profile.player_id,
    queryFn: async ({ signal }) => {
      const result = await cmd.GET_PLAYER_COMMENTS({ params: { player_id: profile.player_id }, signal, throwRouteError: false });
      if (!Array.isArray(result)) throw new Error(copy("Die Antwort enthält keine lesbare Notizliste."));
      return result;
    },
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const rows = useMemo(() => buildPlayerActivity({
    ...profile,
    // Permission loss must also hide previously cached or embedded notes.
    comments: canReadNotes && Array.isArray(notes.data) ? notes.data : [],
  }, cases, copy), [profile, cases, canReadNotes, notes.data, evidenceLocale()]);
  const filtered = useMemo(() => filterPlayerActivity(rows, { kind, search }), [rows, kind, search]);
  useEffect(() => setVisible(pageSize), [kind, search, profile.player_id]);
  useEffect(() => { if (!canReadNotes && kind === 'notes') setKind(''); }, [canReadNotes, kind]);

  const filtersActive = !!(search.trim() || kind);
  const incomplete = caseLoading || caseError || (canReadNotes && (notes.isFetching || notes.error));
  const sourceCount = source => rows.filter(row => row.kind === source).length;
  const sourceState = source => source === 'cases' && caseLoading ? copy("Wird geladen …")
    : source === 'cases' && caseError ? copy("Unvollständig geladen")
      : source === 'notes' && notes.isFetching ? copy("Wird geladen …")
        : source === 'notes' && notes.error ? copy("Unvollständig geladen")
          : countLabel(sourceCount(source));
  const sources = [
    { kind: 'actions', title: copy("Maßnahmen"), to: '../actions' },
    { kind: 'messages', title: copy("Nachrichten"), to: '../messages' },
    ...(canReadNotes ? [{ kind: 'notes', title: copy("Spielernotizen"), to: '../comments' }] : []),
    { kind: 'cases', title: copy("Fallchronik"), to: '../cases' },
  ];

  return <Stack data-testid="player-activity" gap={3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'player-activity' }}>
    <Typography color="text.secondary" sx={{ maxWidth: '75ch' }}>{copy("Gespeicherte Vorgänge aus allen verfügbaren Quellen.")}</Typography>
    {caseError ? <Alert severity="warning">{copy("Die Fallchronik konnte nicht vollständig geladen werden. Die übrigen Quellen bleiben sichtbar.")}</Alert>
      : caseLoading ? <Stack gap={1}><Typography role="status" variant="body2" color="text.secondary">{copy("Fallchronik wird geladen …")}</Typography><LinearProgress aria-label={copy("Fallchronik wird geladen")} /></Stack> : null}
    {!canReadNotes ? <Typography variant="body2" color="text.secondary">{copy("Spielernotizen sind mit deinen Berechtigungen nicht verfügbar.")}</Typography>
      : notes.error ? <Alert severity="warning" action={<Button onClick={() => notes.refetch()} disabled={notes.isFetching} sx={{ minHeight: 44 }}>{copy("Erneut laden")}</Button>}>{copy("Spielernotizen konnten nicht vollständig geladen werden. Die übrigen Quellen bleiben sichtbar.")}</Alert>
        : notes.isFetching ? <Stack gap={1}><Typography role="status" variant="body2" color="text.secondary">{copy("Spielernotizen werden geladen …")}</Typography><LinearProgress aria-label={copy("Spielernotizen werden geladen")} /></Stack> : null}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 4, alignItems: 'start',
      '@container player-activity (min-width: 900px)': { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' } }}>
      <Stack component="section" aria-label={copy("Verlaufseinträge")} gap={2} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'activity-entries' }}>
        {(rows.length > 0 || filtersActive || incomplete) && <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 2,
          '@container activity-entries (min-width: 600px)': { gridTemplateColumns: 'minmax(0,1fr) 220px' } }}>
          <TextField label={copy("Verlauf suchen")} value={search} onChange={event => setSearch(event.target.value)} fullWidth />
          <TextField select label={copy("Quelle")} value={kind} onChange={event => setKind(event.target.value)} fullWidth slotProps={{ inputLabel: { shrink: true } }}
            SelectProps={{ displayEmpty: true, MenuProps: { MenuListProps: { sx: recordMenuListSx } } }}>
            <MenuItem value="">{copy("Alle Quellen")}</MenuItem>
            {Object.entries(kinds).map(([value, label]) => <MenuItem key={value} value={value} disabled={value === 'notes' && !canReadNotes}>{label}</MenuItem>)}
          </TextField>
        </Box>}
        <Stack direction="row" flexWrap="wrap" alignItems="baseline" columnGap={2} rowGap={1}>
          <Typography variant="body2" role="status">{filtersActive ? `${filtered.length.toLocaleString(evidenceLocale())} von ${rows.length.toLocaleString(evidenceLocale())} ${rows.length === 1 ? copy("Eintrag") : copy("Einträgen")}` : countLabel(rows.length)}{incomplete ? copy(" · bisher geladen") : ''}</Typography>
          <Typography variant="caption" color="text.secondary">{copy("Neueste zuerst")}</Typography>
          {filtersActive && <Button onClick={() => { setSearch(''); setKind(''); }} sx={{ py: 0, px: 0.5 }}>{copy("Filter zurücksetzen")}</Button>}
        </Stack>
        {filtered.length ? <>
          <Box component="ol" aria-label={copy("Chronologischer Moderationsverlauf")} sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {filtered.slice(0, visible).map(row => {
              const hasCase = row.caseId !== null && row.caseId !== undefined && String(row.caseId) !== '';
              const caseRepeatsContent = hasCase && row.content === row.caseTitle;
              return <Stack component="li" key={row.key} gap={0.75} sx={{ minWidth: 0, py: 2.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Stack direction="row" flexWrap="wrap" columnGap={2} rowGap={0.5} sx={{ minWidth: 0 }}>
                  <Typography component="time" dateTime={Number.isFinite(row.timestamp) ? new Date(row.timestamp).toISOString() : undefined} variant="caption" color="text.secondary">
                    {Number.isFinite(row.timestamp) ? new Date(row.timestamp).toLocaleString(evidenceLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : copy("Zeit nicht aufgezeichnet")}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">{row.source}</Typography>
                </Stack>
                <Typography component="h3" variant="body1" fontWeight={600} sx={{ fontSize: '1.125rem !important', minWidth: 0 }}>{row.title}</Typography>
                {row.content && !caseRepeatsContent && <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxWidth: '75ch' }}>{row.content}</Typography>}
                {hasCase && <Link component={RouterLink} to={`../cases?case=${encodeURIComponent(row.caseId)}`} variant="body2" underline="hover" sx={{ alignSelf: 'flex-start', minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere' }}>{copy("Vorfall:")}{' '}{row.caseTitle}</Link>}
                <Typography variant="caption" color="text.secondary" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{row.author ? `Von ${row.author}` : copy("Autor nicht aufgezeichnet")}</Typography>
              </Stack>;
            })}
          </Box>
          {filtered.length > visible && <Button variant="outlined" onClick={() => setVisible(limit => limit + pageSize)} sx={{ alignSelf: 'flex-start' }}>{copy("Weitere Einträge anzeigen (")}{Math.min(pageSize, filtered.length - visible)})</Button>}
        </> : <Stack gap={1} sx={{ py: 2 }}>
          <Typography component="h3" variant="h6">{filtersActive ? copy("Keine passenden Einträge") : incomplete ? copy("Noch keine Einträge verfügbar") : copy("Noch kein Verlauf")}</Typography>
          <Typography color="text.secondary">{kind === 'notes' && notes.isLoading ? copy("Spielernotizen werden geladen …")
            : kind === 'notes' && notes.error ? copy("Die Spielernotizen sind derzeit nicht verfügbar.")
              : filtersActive ? copy("Ändere die Suche oder setze die Filter zurück.")
                : incomplete ? copy("Aus den bereits geladenen Quellen liegen keine Einträge vor.") : copy("Hier erscheinen gespeicherte Maßnahmen, Nachrichten, Notizen und Falländerungen.")}</Typography>
        </Stack>}
        {rows.some(row => !Number.isFinite(row.timestamp)) && <Typography variant="caption" color="text.secondary">{copy("Einträge ohne aufgezeichnete Zeit stehen am Ende.")}</Typography>}
      </Stack>
      <Stack component="aside" aria-labelledby="activity-sources-title" gap={2} sx={{ minWidth: 0, borderTop: '1px solid', borderColor: 'divider', pt: 3,
        '@container player-activity (min-width: 900px)': { borderTop: 0, pt: 0, borderLeft: '1px solid', borderColor: 'divider', pl: 4 } }}>
        <Typography id="activity-sources-title" component="h3" variant="h6">{copy("Quellen")}</Typography>
        <Stack component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {sources.map(source => <Stack component="li" key={source.kind} direction="row" alignItems="center" justifyContent="space-between" gap={2} sx={{ minWidth: 0, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" fontWeight={600}>{source.title}</Typography>
              <Typography variant="caption" color="text.secondary">{sourceState(source.kind)}</Typography>
            </Box>
            <Link component={RouterLink} to={source.to} aria-label={copy("{{value0}} öffnen", {value0: source.title})} underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, flexShrink: 0 }}>{copy("Öffnen")}</Link>
          </Stack>)}
        </Stack>
        <Typography variant="caption" color="text.secondary">{copy("Anzahl aller geladenen Einträge, unabhängig vom Filter. Automatische Informationsnachrichten sind im Verlauf gekennzeichnet.")}</Typography>
      </Stack>
    </Box>
    <Divider />
    <Typography variant="caption" color="text.secondary" sx={{ maxWidth: '100ch' }}>{copy("Eine Fallzuordnung oder Informationsnachricht allein belegt keinen Verstoß.")}</Typography>
  </Stack>;
}
