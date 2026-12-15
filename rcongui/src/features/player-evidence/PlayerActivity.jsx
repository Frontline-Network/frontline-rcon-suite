import useAuroraPhone from "@/hooks/useAuroraPhone";
import {PhoneSegments} from "@/components/shared/PhoneControls";
import MobileDisclosure from "@/components/shared/MobileDisclosure";
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { playerEditorError } from '@/hooks/player-editor-errors.mjs';
import { execute } from '@/utils/fetchUtils';
import { Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import { usePlayerNotes } from './usePlayerNotes';
import { copy, evidenceLocale, evidenceLabels } from './copy';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Divider, Link, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { buildPlayerActivity, filterPlayerActivity } from './activity-data.mjs';
import { recordMenuListSx } from './layout';

function ActivityText({ content, compact }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const long = compact && (content.length > 155 || content.split("\n").length > 4);
  return <>
    <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxWidth: '75ch',
      ...(long && !expanded && { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }}>
      {content}
    </Typography>
    {long && <Button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
      sx={{ minHeight: 44, alignSelf: 'flex-start', px: 0 }}>
      {t(expanded ? 'mobileLive.readLess' : 'mobileLive.readMore')}
    </Button>}
  </>;
}

const kinds = evidenceLabels({ actions: 'Maßnahmen', messages: 'Nachrichten', notes: 'Spielernotizen', cases: 'Fallchronik' });
const pageSize = 25;
const countLabel = count => `${count.toLocaleString(evidenceLocale())} ${count === 1 ? copy("Eintrag") : copy("Einträge")}`;

export default function PlayerActivity({ profile, cases = [], caseLoading = false, caseError = null }) {
  const navigate = useNavigate();
  const notes = usePlayerNotes(profile.player_id);
  const canReadNotes = notes.canRead;
  const [search, setSearch] = useState('');
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const kind = Object.keys(kinds).includes(params.get('source')) ? params.get('source') : '';
  const setKind = value => { setParams(p => { value ? p.set('source', value) : p.delete('source'); return p; }); setActionType(''); };
  const [author, setAuthor] = useState('');
  const [actionType, setActionType] = useState('');
  const [from, setFrom] = useState('');
  const [till, setTill] = useState('');
  const [newNote, setNewNote] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const resetFilters = () => { setSearch(''); setKind(''); setAuthor(''); setFrom(''); setTill(''); };
  const saveNote = async () => {
    setSaving(true); setSaveError('');
    try {
      const response = await execute('post_player_comment', { player_id: profile.player_id, comment: newNote.trim() });
      const data = await response.json();
      if (!response.ok || data.failed) throw new Error(data.error || t('errors.commentSaveFailed'));
      setNewNote(null); if (notes.canRead) await notes.refetch();
    } catch (e) { setSaveError(e); } finally { setSaving(false); }
  };
  const [visible, setVisible] = useState(pageSize);
  const rows = useMemo(() => buildPlayerActivity({
    ...profile,
    // Permission loss must also hide previously cached or embedded notes.
    comments: canReadNotes && Array.isArray(notes.data) ? notes.data : [],
  }, cases, copy), [profile, cases, canReadNotes, notes.data, evidenceLocale()]);
  const filtered = useMemo(() => filterPlayerActivity(rows, { kind, search, author, actionType, from, till }), [rows, kind, search, author, actionType, from, till]);
  useEffect(() => setVisible(pageSize), [kind, search, profile.player_id]);
  useEffect(() => { if (!canReadNotes && kind === 'notes') setKind(''); }, [canReadNotes, kind]);

  const phone=useAuroraPhone();
  const filtersActive = !!(search.trim() || kind || author || actionType || from || till);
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

  return <Stack data-testid="player-activity" gap={phone?1:3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'player-activity' }}>
{!phone&&<>    {notes.canWrite && <Button variant="outlined" onClick={() => { setNewNote(''); setSaveError(''); }} sx={{ alignSelf: 'flex-start' }}>{t('records.playerDetails.addComment')}</Button>}
    <Typography color="text.secondary" sx={{ maxWidth: '75ch' }}>{copy("Gespeicherte Vorgänge aus allen verfügbaren Quellen.")}</Typography></>}
    {caseError ? <Alert severity="warning">{copy("Die Fallchronik konnte nicht vollständig geladen werden. Die übrigen Quellen bleiben sichtbar.")}</Alert>
      : caseLoading ? <Stack gap={1}><Typography role="status" variant="body2" color="text.secondary">{copy("Fallchronik wird geladen …")}</Typography><LinearProgress aria-label={copy("Fallchronik wird geladen")} /></Stack> : null}
    {!canReadNotes ? <Typography variant="body2" color="text.secondary">{copy("Spielernotizen sind mit deinen Berechtigungen nicht verfügbar.")}</Typography>
      : notes.error ? <Alert severity="warning" action={<Button onClick={() => notes.refetch()} disabled={notes.isFetching} sx={{ minHeight: 44 }}>{copy("Erneut laden")}</Button>}>{copy("Spielernotizen konnten nicht vollständig geladen werden. Die übrigen Quellen bleiben sichtbar.")}</Alert>
        : notes.isFetching ? <Stack gap={1}><Typography role="status" variant="body2" color="text.secondary">{copy("Spielernotizen werden geladen …")}</Typography><LinearProgress aria-label={copy("Spielernotizen werden geladen")} /></Stack> : null}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 4, alignItems: 'start',
      '@container player-activity (min-width: 900px)': { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)' } }}>
      <Stack component="section" aria-label={copy("Verlaufseinträge")} gap={2} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'activity-entries' }}>
<MobileDisclosure sheet leading={phone?          <TextField label={copy("Verlauf suchen")} value={search} onChange={event => setSearch(event.target.value)} fullWidth />:null} active={[kind,from,till,author,kind==="actions"&&actionType].filter(Boolean).length}>
        {<Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 2,
          '@container activity-entries (min-width: 600px)': { gridTemplateColumns: 'minmax(0,1fr) 220px' } }}>{!phone&&          <TextField label={copy("Verlauf suchen")} value={search} onChange={event => setSearch(event.target.value)} fullWidth />}          {phone?<PhoneSegments label={copy("Quelle")} value={kind} onChange={setKind} options={[{value:"",label:t("common.all")},...Object.entries(kinds).map(([value,label])=>({value,label,disabled:value==="notes"&&!canReadNotes}))]}/>: <TextField select label={copy("Quelle")} value={kind} onChange={event => setKind(event.target.value)} fullWidth slotProps={{ inputLabel: { shrink: true } }}
            SelectProps={{ displayEmpty: true, MenuProps: { MenuListProps: { sx: recordMenuListSx } } }}>
            <MenuItem value="">{copy("Alle Quellen")}</MenuItem>
            {Object.entries(kinds).map(([value, label]) => <MenuItem key={value} value={value} disabled={value === 'notes' && !canReadNotes}>{label}</MenuItem>)}
          </TextField>}
        </Box>}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2,minmax(0,1fr))' }, gap: 2 }}>
          {kind === 'actions' && <TextField select label={t('records.playerDetails.actionType')} value={actionType} onChange={e => setActionType(e.target.value)}>
            <MenuItem value="">{t('common.all')}</MenuItem>
            {[...new Set(['PUNISH', 'KICK', 'TEMPBAN', 'PERMABAN', ...rows.filter(row => row.kind === 'actions').map(row => row.actionType)])].filter(Boolean).map(type => <MenuItem key={type} value={type}>{t(`actions.types.${type}`, { defaultValue: type })}</MenuItem>)}
          </TextField>}
          <TextField label={t('records.playerDetails.author')} value={author} onChange={e => setAuthor(e.target.value)} />
          <TextField type="datetime-local" label={t('records.playerDetails.startDate')} value={from} onChange={e => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField type="datetime-local" label={t('records.playerDetails.endDate')} value={till} onChange={e => setTill(e.target.value)} InputLabelProps={{ shrink: true }} />
        </Box>
        </MobileDisclosure>
        <Stack direction="row" flexWrap="wrap" alignItems="baseline" columnGap={2} rowGap={1}>
          <Typography variant="body2" role="status">{filtersActive ? copy(rows.length === 1 ? '{{shown}} von {{total}} Eintrag' : '{{shown}} von {{total}} Einträgen', { shown: filtered.length.toLocaleString(evidenceLocale()), total: rows.length.toLocaleString(evidenceLocale()) }) : countLabel(rows.length)}{incomplete ? copy(" · bisher geladen") : ''}</Typography>
          <Typography variant="caption" color="text.secondary">{copy("Neueste zuerst")}</Typography>
          {filtersActive && <Button onClick={resetFilters} sx={{ py: 0, px: 0.5 }}>{copy("Filter zurücksetzen")}</Button>}
        </Stack>
        {filtered.length ? <>
          <Box component="ol" aria-label={copy("Chronologischer Moderationsverlauf")} sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {filtered.slice(0, visible).map(row => {
              const hasCase = row.caseId !== null && row.caseId !== undefined && String(row.caseId) !== '';
              const caseRepeatsContent = hasCase && row.content === row.caseTitle;
              return <Stack component="li" key={row.key} gap={0.75} sx={{ minWidth: 0, py:phone?1.5:2.5, borderTop: '1px solid', borderColor: 'divider' }}>
                <Stack direction="row" flexWrap="wrap" columnGap={2} rowGap={0.5} sx={{ minWidth: 0 }}>
                  <Typography component="time" dateTime={Number.isFinite(row.timestamp) ? new Date(row.timestamp).toISOString() : undefined} variant="caption" color="text.secondary">
                    {Number.isFinite(row.timestamp) ? new Date(row.timestamp).toLocaleString(evidenceLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : copy("Zeit nicht aufgezeichnet")}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">{row.source}</Typography>
                </Stack>
                <Typography component="h3" variant="body1" fontWeight={600} sx={{ fontSize: '1.125rem !important', minWidth: 0 }}>{row.title}</Typography>
                {row.content && !caseRepeatsContent && <ActivityText compact={phone && !search.trim()} content={row.content} />}
                {hasCase && <Link component={RouterLink} to={`../cases?case=${encodeURIComponent(row.caseId)}`} variant="body2" underline="hover" sx={{ alignSelf: 'flex-start', minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere' }}>{copy("Vorfall:")}{' '}{row.caseTitle}</Link>}
                <Typography variant="caption" color="text.secondary" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{row.author ? copy('Von {{author}}', { author: row.author }) : copy("Autor nicht aufgezeichnet")}</Typography>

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
            <Button onClick={() => source.kind === 'cases' ? navigate(source.to) : setKind(source.kind)} aria-label={copy("{{value0}} öffnen", {value0: source.title})} sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, flexShrink: 0 }}>{copy("Öffnen")}</Button>
          </Stack>)}
        </Stack>
        <Typography variant="caption" color="text.secondary">{copy("Anzahl aller geladenen Einträge, unabhängig vom Filter. Automatische Informationsnachrichten sind im Verlauf gekennzeichnet.")}</Typography>
      </Stack>
    </Box>
    <Divider />
    <Typography variant="caption" color="text.secondary" sx={{ maxWidth: '100ch' }}>{copy("Eine Fallzuordnung oder Informationsnachricht allein belegt keinen Verstoß.")}</Typography>
{phone&&notes.canWrite&&<Box data-phone-footer=""><Button variant="contained" fullWidth onClick={()=>{setNewNote('');setSaveError('')}}>{t('records.playerDetails.addComment')}</Button></Box>}

    {newNote !== null && <Dialog open onClose={saving ? undefined : () => setNewNote(null)} fullWidth maxWidth="sm">
      <DialogTitle>{t('records.playerDetails.addComment')}</DialogTitle><DialogContent>
        {saveError && <Alert severity="error">{playerEditorError(saveError, t, 'errors.commentSaveFailed')}</Alert>}
        <TextField autoFocus multiline minRows={3} fullWidth label={t('records.playerDetails.newComment')} value={newNote} onChange={e => setNewNote(e.target.value)} disabled={saving} sx={{ mt: 1 }} />
      </DialogContent><DialogActions><Button onClick={() => setNewNote(null)} disabled={saving}>{t('common.cancel')}</Button>
        <Button onClick={saveNote} disabled={saving || !newNote.trim()}>{t('common.save')}</Button></DialogActions>
    </Dialog>}
  </Stack>;
}
