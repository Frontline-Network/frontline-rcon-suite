import useAuroraPhone from "@/hooks/useAuroraPhone";
import { useTranslation } from 'react-i18next';
import { copy, evidenceLocale, evidenceLabels, actionTypeLabel, logTypeLabel } from './copy';
import { useEffect, useRef, useState } from 'react';
import { useOutletContext, useSearchParams, Link as RouterLink } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Card, CardActionArea, CardContent, Checkbox, Chip, Dialog,
  DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, IconButton,
  LinearProgress, Menu, MenuItem, Stack, TextField, Typography, Link, CircularProgress,
} from '@mui/material';
import {
  Add, Close, Download, FolderOpen, MoreVert,
  ImageOutlined, LinkOutlined, MovieOutlined, DescriptionOutlined, UploadFile,
} from '@mui/icons-material';
import { createEvidenceError, evidenceErrorMessage } from './request-errors.mjs';
import { evidenceRequest as api, evidenceUrl, uploadFile } from './api';
import { categories, bytes, youtubeId, utcTime } from './utils.mjs';
import PlayerDetailView from '@/pages/records/players/[playerId]/[detail]';
import PlayerOverview from './PlayerOverview';
import PlayerIdentity from './PlayerIdentity';
import PlayerHistory from './PlayerHistory';
import PlayerActivity from './PlayerActivity';
import CaseWorkspace from './CaseWorkspace';
import EvidenceCollection from './EvidenceCollection';
import { recordContentSx, recordDialogSx, recordMenuListSx } from './layout';
import { isFakeMode } from '@/mirage/demo-data';
import { useGlobalStore } from '@/stores/global-state';

const date = value => Number.isFinite(utcTime(value)) ? new Date(utcTime(value)).toLocaleString(evidenceLocale()) : copy("Nicht aufgezeichnet");
const label = c => c.case_details?.title || c.reason;
const icon = { image: ImageOutlined, video: MovieOutlined, link: LinkOutlined, log: DescriptionOutlined };
const kindLabel = evidenceLabels({ image: 'Screenshot', video: 'Video', link: 'Link', log: 'Protokoll' });

function Empty({ title, children }) {
  return <Stack alignItems="center" spacing={1.5} sx={{ py: 4, px: 2, textAlign: 'center' }}>
    <FolderOpen sx={{ fontSize: 44, color: 'text.secondary' }} /><Typography variant="h6">{title}</Typography>
    <Typography color="text.secondary" sx={{ maxWidth: 450 }}>{children}</Typography>
  </Stack>;
}

function FormDialog({ title, fields, onSave, onClose, children, saveLabel = copy('Speichern') }) {
  useTranslation('playerEvidence');
  const [values, setValues] = useState(Object.fromEntries(fields.map(f => [f.name, f.value ?? ''])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{ sx: recordDialogSx }}>
    <Box component="form" onSubmit={async e => { e.preventDefault(); setBusy(true); setError(''); try { await onSave(values); onClose(); } catch (e) { setError(e); } finally { setBusy(false); } }}>
      <DialogTitle>{title}</DialogTitle><DialogContent><Stack gap={2} sx={{ pt: 1 }}>
        {error && <Alert severity="error">{evidenceErrorMessage(error, copy)}</Alert>}{children}
        {fields.map(f => <TextField key={f.name} label={f.label} value={values[f.name]} required={f.required}
          type={f.type || 'text'} multiline={!!f.multiline} minRows={f.multiline ? 3 : undefined} select={!!f.options}
          SelectProps={f.options ? { MenuProps: { MenuListProps: { sx: recordMenuListSx } } } : undefined}
          slotProps={f.type ? { inputLabel: { shrink: true } } : undefined}
          inputProps={{ maxLength: f.max || 4000, min: 0 }}
          onChange={e => setValues(v => ({ ...v, [f.name]: e.target.value }))}>
          {f.options && Object.entries(f.options).map(([v, t]) => <MenuItem key={v} value={v}>{copy(t)}</MenuItem>)}
        </TextField>)}
      </Stack></DialogContent><DialogActions><Button disabled={busy} onClick={onClose}>{copy("Abbrechen")}</Button>
        <Button type="submit" variant="contained" disabled={busy}>{busy ? copy("Wird gespeichert …") : saveLabel}</Button></DialogActions>
    </Box>
  </Dialog>;
}

function EvidenceCard({ item, onOpen, onRemove, onResume, rights, showCase = true, collection = false }) {
  const Icon = icon[item.kind] || DescriptionOutlined;
  const [previewFailed, setPreviewFailed] = useState(false);
  const [menu, setMenu] = useState(null);
  const visual = ['image', 'video'].includes(item.kind);
  return <Card variant="outlined" sx={{ p: 0, ...(collection ? { display: 'flex', flexDirection: 'column' } : {}), containerType: 'inline-size', containerName: 'player-evidence-card', borderRadius: theme => `${theme.frontline?.geometry?.radius?.structure ?? 0}px`, alignSelf: collection ? 'stretch' : 'start', opacity: item.state === 'deleted' ? .65 : 1, minWidth: 0 }}>
    <CardActionArea disabled={item.state !== 'ready'} onClick={() => onOpen(item)} aria-label={copy("Beleg öffnen: {{value0}}", {value0: item.details.title})} sx={collection ? { display: 'block', flex: 1 } : undefined}>
      <Box sx={{ ...((visual || collection) ? { aspectRatio: '16/9', ...(collection ? { position: 'relative', width: '100%', maxHeight: 200 } : {}) } : { py: 2, px: 2 }), bgcolor: 'action.hover', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
        {collection && item.state === 'ready' && item.kind === 'log' ? <Stack gap={1.5} sx={{ p: 2, width: '100%', height: '100%', minWidth: 0, overflow: 'hidden', boxSizing: 'border-box', alignItems: 'flex-start' }}>
          <DescriptionOutlined sx={{ color: 'text.secondary' }} />
          <Box component="pre" sx={{ m: 0, fontFamily: 'monospace', fontSize: '.875rem', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{(item.details.lines || []).map(line => line.raw).join('\n') || copy("Keine Vorschau verfügbar.")}</Box>
        </Stack> : item.state === 'ready' && visual && !previewFailed ?
          <Box component="img" src={isFakeMode() && item.details.demo_preview ? item.details.demo_preview : evidenceUrl(`evidence/${item.id}/thumbnail`)} alt={item.details.title} loading="lazy"
            onError={() => setPreviewFailed(true)} sx={{ ...(collection ? { position: 'absolute', inset: 0 } : {}), width: '100%', height: '100%', objectFit: collection ? 'contain' : 'cover' }} /> :
          <Stack direction={visual ? 'column' : 'row'} alignItems="center" gap={1}><Icon sx={{ fontSize: visual ? 44 : 24, color: 'text.secondary' }} />
            <Typography variant="caption" sx={{ px: collection ? 2 : 0, overflowWrap: 'anywhere', textAlign: 'center' }}>{item.state === 'pending' ? copy("Upload ausstehend") : item.state === 'deleted' ? copy("Entfernt") : collection && item.kind === 'link' ? item.details.url : kindLabel[item.kind]}</Typography></Stack>}
      </Box>
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}><Stack gap={1.5}>
        <Stack gap={1} alignItems="start">
          <Typography fontWeight={650} sx={{ minHeight: collection ? 52 : undefined, overflowWrap: 'anywhere', hyphens: 'auto', fontSize: '1.125rem !important', '@container player-evidence-card (max-width: 240px)': { fontSize: '1rem !important' } }}>{item.details.title}</Typography>
          <Chip size="small" label={item.state === 'deleted' ? copy("Entfernt") : item.state === 'pending' ? copy("Upload ausstehend") : kindLabel[item.kind]} />
        </Stack>
        {!collection && item.state === 'ready' && item.kind === 'log' && <Typography component="pre" variant="body2" color="text.secondary" sx={{ m: 0, fontFamily: 'monospace', fontSize: '.875rem !important', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{(item.details.lines || []).slice(0, 2).map(line => line.raw).join('\n')}</Typography>}
        {showCase && <Typography variant="body2" color="text.secondary" sx={{ fontSize: '.9375rem !important' }}>{item.caseTitle}</Typography>}
        {collection ? <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5 }}>
          <Box><Typography component="dt" variant="caption" color="text.secondary">{copy("Hinzugefügt von")}</Typography><Typography component="dd" sx={{ m: 0 }}>{item.created_by || copy("Nicht aufgezeichnet")}</Typography></Box>
          <Box><Typography component="dt" variant="caption" color="text.secondary">{copy("Hinzugefügt am")}</Typography><Typography component="dd" sx={{ m: 0 }}>{date(item.created_at)}</Typography></Box>
        </Box> : <Typography variant="caption" color="text.secondary">{item.created_by}<br />{date(item.created_at)}</Typography>}
        {item.state === 'deleted' && <Typography variant="body2">{item.details.deleted_reason}</Typography>}
        {collection && item.state === 'ready' && <Typography variant="body2" color="primary.main" sx={{ fontSize: '1rem !important' }}>{copy("Beleg öffnen")}</Typography>}
      </Stack>
      </CardContent>
    </CardActionArea>
    <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} sx={{ px: 2, pb: 1 }}>
      {showCase && item.caseId ? <Link component={RouterLink} to={`../cases?case=${encodeURIComponent(item.caseId)}`} variant="body2">{copy("Zum Vorfall")}</Link> : <Box />}
      {item.state === 'pending' && rights.upload && <Button size="small" onClick={() => onResume(item)}>{copy("Fortsetzen")}</Button>}
      {item.state !== 'deleted' && rights.delete && <IconButton aria-label={copy("Aktionen für Beleg: {{value0}}", {value0: item.details.title})} aria-haspopup="menu" aria-expanded={!!menu}
        onClick={e => setMenu(e.currentTarget)} sx={{ width: 44, height: 44 }}><MoreVert /></IconButton>}
    </Stack>
    <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}
      MenuListProps={{ sx: recordMenuListSx }}>
      <MenuItem sx={{ color: 'error.main' }} onClick={() => { setMenu(null); onRemove(item); }}>{copy("Beleg entfernen")}</MenuItem>
    </Menu>
  </Card>;
}

function MediaDialog({ item, onClose, rights }) {
  const details = item.details;
  const id = item.kind === 'link' && youtubeId(details.url);
  const [play, setPlay] = useState(false);
  const [failed, setFailed] = useState(false);
  const content = isFakeMode() && details.demo_preview ? details.demo_preview : evidenceUrl(`evidence/${item.id}/content`);
  return <Dialog open onClose={onClose} maxWidth="lg" fullWidth PaperProps={{ sx: recordDialogSx }}>
    <DialogTitle sx={{ pr: 7 }}>{details.title}<IconButton aria-label={copy("Beleg schließen")} onClick={onClose} sx={{ position: 'absolute', right: 12, top: 12 }}><Close /></IconButton></DialogTitle>
    <DialogContent><Box sx={{ containerType: 'inline-size', containerName: 'evidence-viewer' }}><Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 3,
      '@container evidence-viewer (min-width: 840px)': { gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr)' } }}><Stack gap={2} sx={{ minWidth: 0 }}>
      {failed && <Alert severity="warning">{copy("Die Vorschau ist nicht verfügbar. Das Original kann fehlen, verändert worden sein oder ein nicht unterstütztes Format verwenden.")}</Alert>}
      {item.kind === 'image' && <Box component="img" src={content} alt={details.title} onError={() => setFailed(true)} sx={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }} />}
      {item.kind === 'video' && <Box component="video" controls autoPlay={false} src={`${content}#t=${details.start_seconds || 0}${details.end_seconds ? `,${details.end_seconds}` : ''}`}
        onError={() => setFailed(true)} sx={{ width: '100%', maxHeight: '65vh', bgcolor: '#000' }} />}
      {item.kind === 'link' && <><Alert severity="info">{copy("Externe Quelle. Der Inhalt wurde nicht archiviert und kann sich ändern oder verschwinden.")}</Alert>
        <Link href={details.url} target="_blank" rel="noopener noreferrer" sx={{ overflowWrap: 'anywhere' }}>{details.url}</Link>
        {id && (play ? <Box component="iframe" title={details.title} src={`https://www.youtube-nocookie.com/embed/${id}?start=${Math.floor(details.start_seconds || 0)}${details.end_seconds ? `&end=${Math.floor(details.end_seconds)}` : ''}`}
          allow="fullscreen" allowFullScreen referrerPolicy="no-referrer" sx={{ width: '100%', aspectRatio: '16/9', border: 0 }} /> :
          <Button onClick={() => setPlay(true)}>{copy("YouTube-Video laden")}</Button>)}</>}
      {item.kind === 'log' && (details.lines || []).map(line => <Box key={line.id} sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 1 }}>
        <Typography variant="caption">{date(line.event_time)}{' '}{copy("· Server")}{' '}{line.server} · {logTypeLabel(line.type)}{' '}{copy("· Quelle #")}{line.id}</Typography>
        <Typography component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'monospace' }}>{line.raw}</Typography></Box>)}
    </Stack><Stack gap={2} sx={{ minWidth: 0 }}>
      <Chip size="small" label={kindLabel[item.kind]} sx={{ alignSelf: 'start' }} />
      {item.caseTitle && <Box><Typography variant="caption" color="text.secondary">{copy("Zugehöriger Vorfall")}</Typography><Typography fontWeight={600}>{item.caseTitle}</Typography></Box>}
      {details.description && <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{details.description}</Typography>}
      <Divider />
      <Box><Typography variant="caption" color="text.secondary">{copy("Gesichert von")}</Typography><Typography>{item.created_by}</Typography><Typography variant="body2" color="text.secondary">{date(item.created_at)}</Typography></Box>
      <Box><Typography variant="caption" color="text.secondary">{copy("Ereigniszeit")}</Typography><Typography>{date(details.occurred_at)}</Typography></Box>
      {details.sha256Checksum && <Box component="details"><Typography component="summary" variant="body2">{copy("Original und Prüfsumme")}</Typography>
        <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>SHA-256: {details.sha256Checksum}</Typography></Box>}
    </Stack></Box></Box></DialogContent><DialogActions>
      {rights.export && ['image', 'video'].includes(item.kind) && <Button startIcon={<Download />} href={`${content}?download=1`}>{copy("Original herunterladen")}</Button>}
      <Button onClick={onClose}>{copy("Schließen")}</Button>
    </DialogActions>
  </Dialog>;
}

function UploadDialog({ caseId, pending, quota, onSaved, onClose }) {
  useTranslation('playerEvidence');
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState(pending?.details.title || '');
  const [description, setDescription] = useState('');
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [record, setRecord] = useState(pending);
  const controller = useRef();
  const input = useRef();
  useEffect(() => () => controller.current?.abort(), []);
  const choose = chosen => { if (chosen) { setFile(chosen); if (!title) setTitle(chosen.name); } };
  const busy = progress !== null;
  const available = quota ? Math.max(0, quota.quota - quota.used) : null;
  const exceedsQuota = !record && file && available !== null && file.size > available;
  const start = async () => {
    setError(''); setProgress(0); controller.current = new AbortController();
    try {
      let upload;
      if (record) {
        if (file.size !== Number(record.details.size) || file.type !== record.details.mime) throw createEvidenceError("Bitte dieselbe Originaldatei auswählen. Größe und Format stimmen nicht überein.", copy);
        try { await api(`evidence/${record.id}/complete`, {}); onSaved(); onClose(); return; } catch (e) { if (e.status !== 409) throw e; }
        upload = await api(`evidence/${record.id}/resume`, {});
      } else {
        upload = await api(`cases/${caseId}/evidence`, { title, description, mime: file.type, size: file.size });
        setRecord({ ...upload, details: { title, mime: file.type, size: file.size } });
      }
      await uploadFile(upload.session_url, file, setProgress, controller.current.signal);
      await api(`evidence/${upload.id}/complete`, {});
      onSaved(); onClose();
    } catch (e) {
      if (e.evidence_id) setRecord({ id: e.evidence_id, details: { title, size: file.size, mime: file.type } });
      setError(e.name === 'AbortError' ? createEvidenceError("Upload pausiert. Der Beleg bleibt zum Fortsetzen in der Akte.", copy, { cause: e }) : e); onSaved();
    }
    finally { setProgress(null); }
  };
  return <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" PaperProps={{ sx: recordDialogSx }}>
    <DialogTitle>{pending ? copy("Upload fortsetzen") : copy("Screenshot oder Clip sichern")}</DialogTitle><DialogContent><Stack gap={2} sx={{ pt: 1 }}>
      {error && <Alert severity="error">{evidenceErrorMessage(error, copy)}</Alert>}
      {exceedsQuota && <Alert severity="warning">{quota?.purchase_enabled === true
        ? copy('Die Datei überschreitet den freien Beweisspeicher. Erweitere dein Kontingent auf fln.gg oder entferne nicht mehr benötigte Belege.')
        : copy('Die Datei überschreitet den freien Beweisspeicher. Entferne nicht mehr benötigte Belege oder wende dich an den Betreiber.')}</Alert>}
      <Box onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!busy) choose(e.dataTransfer.files[0]); }}
        onPaste={e => { const image = [...e.clipboardData.items].find(i => i.type.startsWith('image/')); if (image && !busy) choose(image.getAsFile()); }}
        tabIndex={0} role="group" aria-label={copy("Datei ablegen oder Screenshot einfügen")}
        sx={{ p: 4, textAlign: 'center', border: '1px dashed', borderColor: 'divider', borderRadius: 2, bgcolor: 'action.hover' }}>
        <UploadFile sx={{ fontSize: 40, color: 'primary.main' }} />
        <Typography sx={{ my: 1 }}>{file ? `${file.name} · ${(file.size / 1e6).toLocaleString(evidenceLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${copy('MB')}` : copy("Datei ablegen oder Screenshot aus der Zwischenablage einfügen")}</Typography>
        <Button disabled={busy} onClick={() => input.current.click()}>{copy("Datei auswählen")}</Button>
        <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" onChange={e => choose(e.target.files[0])} />
      </Box>
      <Typography variant="caption" color="text.secondary">{copy("Screenshots bis 20 MB · Clips bis 500 MB. Die verfügbare Größe kann durch das Kundenkontingent begrenzt sein.")}</Typography>
      <TextField label={copy("Titel")} value={title} required disabled={busy || !!pending} onChange={e => setTitle(e.target.value)} inputProps={{ maxLength: 180 }} />
      {!pending && <TextField label={copy("Beschreibung")} multiline minRows={2} value={description} disabled={busy} onChange={e => setDescription(e.target.value)} inputProps={{ maxLength: 4000 }} />}
      {busy && <><LinearProgress variant="determinate" value={progress} /><Typography role="status">{progress}{copy("% hochgeladen")}</Typography></>}
    </Stack></DialogContent><DialogActions>
      {busy ? <Button onClick={() => controller.current?.abort()}>{copy("Pausieren")}</Button> : <Button onClick={onClose}>{copy("Schließen")}</Button>}
      <Button variant="contained" disabled={busy || !file || !title.trim() || !!exceedsQuota} onClick={start}>{copy("Beleg sichern")}</Button>
    </DialogActions>
  </Dialog>;
}

export function LogCaptureDialog({ caseId, playerId, cases, onClose, onSaved, logIds }) {
  useTranslation('playerEvidence');
  const [chosenCase, setChosenCase] = useState(caseId || '');
  const [ids, setIds] = useState(logIds || []);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const logs = useQuery({ queryKey: ['evidence-logs', playerId], queryFn: () => api(`logs?player_id=${encodeURIComponent(playerId)}`) });
  return <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md" PaperProps={{ sx: recordDialogSx }}><DialogTitle>{copy("Protokollzeilen dauerhaft sichern")}</DialogTitle>
    <DialogContent><Stack gap={2} sx={{ pt: 1 }}>{(error || logs.error) && <Alert severity="error">{evidenceErrorMessage(error || logs.error, copy)}</Alert>}
      {!caseId && <TextField select label={copy("Vorfall")} value={chosenCase} onChange={e => setChosenCase(e.target.value)}>
        {cases.map(c => <MenuItem value={c.id} key={c.id}>{label(c)}</MenuItem>)}</TextField>}
      <TextField label={copy("Protokolle durchsuchen")} value={query} onChange={e => setQuery(e.target.value)} />
      <Typography variant="body2" color="text.secondary">{copy("Bis zu 20 Zeilen aus den letzten 100 Spielereinträgen dieses Servers. Der Originaltext wird mit Quelle und Zeit gespeichert.")}</Typography>
      {logs.isLoading && <CircularProgress size={24} />}
      {(logs.data || []).filter(l => l.raw.toLowerCase().includes(query.toLowerCase())).map(l => <FormControlLabel key={l.id}
        control={<Checkbox checked={ids.includes(l.id)} disabled={!ids.includes(l.id) && ids.length >= 20} onChange={(_, checked) => setIds(v => checked ? [...v, l.id] : v.filter(id => id !== l.id))} />}
        label={<Box><Typography variant="caption">{date(l.event_time)}{' '}{copy("· Server")}{' '}{l.server} · {logTypeLabel(l.type)}</Typography><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{l.raw}</Typography></Box>} />)}
    </Stack></DialogContent><DialogActions><Button onClick={onClose} disabled={busy}>{copy("Abbrechen")}</Button><Button variant="contained" disabled={busy || !ids.length || !chosenCase}
      onClick={async () => { setBusy(true); try { await api(`cases/${chosenCase}/evidence`, { kind: 'log', log_ids: ids }); onSaved(); onClose(); } catch (e) { setError(e); } finally { setBusy(false); } }}>{copy("Auswahl sichern")}</Button></DialogActions>
  </Dialog>;
}

export default function Workbench({ section = 'overview' }) {
  const phone = useAuroraPhone();
  useTranslation('playerEvidence');
  const { profile, phonePlayer, evidenceCapabilities: capabilities } = useOutletContext();
  const rights = capabilities?.permissions || {};
  const server = useGlobalStore(state => state.serverState?.server_number);
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState(null);
  const [media, setMedia] = useState(null);
  const [error, setError] = useState('');
  const [caseSearch, setCaseSearch] = useState('');
  const client = useQueryClient();
  const caseKey = ['player-cases', server, profile.player_id];
  const query = useQuery({ queryKey: caseKey, enabled: !!capabilities?.enabled && !['history', 'identity'].includes(section),
    queryFn: () => api(`cases?player_id=${encodeURIComponent(profile.player_id)}`) });
  const quota = useQuery({ queryKey: ['evidence-quota', server], enabled: !!capabilities?.enabled && rights.upload && ['cases', 'evidence'].includes(section),
    queryFn: () => api('quota'), retry: false, staleTime: 60000, refetchOnWindowFocus: 'always' });
  const refresh = () => { client.invalidateQueries({ queryKey: caseKey }); client.invalidateQueries({ queryKey: ['evidence-quota'] }); };
  if (!capabilities?.enabled) return <PlayerDetailView />;
  const cases = query.data || [];
  const selected = cases.find(c => c.id === params.get('case')) || cases[0];
  const items = cases.flatMap(c => (c.evidence || []).map(e => ({ ...e, caseTitle: label(c), caseId: c.id })));
  const selectCase = id => setParams(p => { p.set('case', id); return p; });
  const operate = async (operation, payload = {}) => {
    try { setError(''); await api(`cases/${selected.id}`, { operation, revision: selected.revision, ...payload }); refresh(); }
    catch (e) { setError(e); refresh(); throw e; }
  };
  const fields = [
    { name: 'title', label: copy("Titel"), required: true, max: 180, value: dialog === 'edit' ? label(selected) : '' },
    { name: 'category', label: copy("Kategorie"), options: categories, value: dialog === 'edit' ? selected.case_details?.category || 'other' : 'other' },
    { name: 'description', label: copy("Beschreibung"), multiline: true, max: 8000, value: dialog === 'edit' ? selected.reason : '' },
    { name: 'occurred_at', label: copy("Ereigniszeit (optional)"), type: 'datetime-local', value: '' },
  ];
  const gallery = (evidence, { compact = false, collection = false } = {}) => evidence.length ? <Box sx={{ display: 'grid', gridTemplateColumns: collection ? 'minmax(0,1fr)' : compact ? 'repeat(auto-fit,minmax(min(100%,248px),1fr))' : 'repeat(auto-fill,minmax(min(100%,320px),1fr))',
    ...(collection ? { '@container evidence-collection (min-width: 720px)': { gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }, '@container evidence-collection (min-width: 1280px)': { gridTemplateColumns: 'repeat(3,minmax(0,1fr))' } } : {}),
    maxWidth: compact && evidence.length === 1 ? 440 : 'none', alignItems: collection ? 'stretch' : 'start', gap: 3 }}>
    {evidence.map(e => <EvidenceCard key={e.id} item={e} rights={rights} collection={collection} showCase={section === 'evidence' && !collection} onOpen={setMedia} onRemove={item => setDialog({ remove: item })} onResume={item => setDialog({ resume: item })} />)}
  </Box> : <Empty title={copy("Noch keine Belege")}>{copy("Screenshots, Clips, Links und gesicherte Protokolle erscheinen hier.")}</Empty>;
  return <Stack gap={3} sx={section === 'overview' ? { width: '100%', minWidth: 0 } : recordContentSx}>
    {section !== 'overview' && (!phone || (rights.manage && section === 'cases')) && <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={2} alignItems={{ sm: 'center' }}>
      {!phone && <Box>
        <Typography component="h2" variant="h5" fontWeight={700}>{{ overview: copy("Alles Wichtige im Blick"), cases: copy("Vorfälle"), evidence: copy("Beweissammlung"), activity: copy("Moderationsverlauf"), history: copy("Spielhistorie"), identity: copy("Identität & Konten") }[section]}</Typography></Box>}
      {rights.manage && section === 'cases' && <Button variant="outlined" startIcon={<Add />} onClick={() => setDialog('create')} sx={{ flexShrink: 0, whiteSpace: 'nowrap', px: 3, minHeight: 44 }}>{copy("Vorfall anlegen")}</Button>}
    </Stack>}
    {(error || (['overview', 'cases', 'evidence'].includes(section) && query.error)) && <Alert severity="error" onClose={() => setError('')}>{evidenceErrorMessage(error || query.error, copy)}</Alert>}
    {query.isLoading && ['overview', 'cases', 'evidence'].includes(section) && <LinearProgress aria-label={copy("Fallakte wird geladen")} />}
    {quota.error && rights.upload && ['cases', 'evidence'].includes(section) && <Alert severity="info">{evidenceErrorMessage(quota.error, copy)}{' '}{copy("Links und Protokollauszüge können weiterhin gesichert werden.")}</Alert>}
    {section === 'overview' && <PlayerOverview phonePlayer={phonePlayer} profile={profile} cases={cases} caseLoading={query.isLoading} caseError={query.error} />}
    {section === 'cases' && !query.isLoading && !query.error && <CaseWorkspace cases={cases} selected={selected} search={caseSearch} setSearch={setCaseSearch}
      selectCase={selectCase} rights={rights} setDialog={setDialog} operate={operate} gallery={gallery} quota={quota.data} />}
    {section === 'evidence' && <EvidenceCollection items={items} loading={query.isLoading} error={query.error} quota={quota.data} gallery={gallery} />}
    {section === 'activity' && <PlayerActivity profile={profile} cases={cases} caseLoading={query.isLoading} caseError={query.error} />}
    {section === 'history' && <PlayerHistory profile={profile} />}
    {section === 'identity' && <PlayerIdentity profile={profile} />}
    {(dialog === 'create' || dialog === 'edit') && <FormDialog title={dialog === 'create' ? copy("Vorfall anlegen") : copy("Vorfall bearbeiten")} fields={fields} onClose={() => setDialog(null)} onSave={async values => {
      const payload = { ...values, occurred_at: values.occurred_at ? new Date(values.occurred_at).toISOString() : (dialog === 'edit' ? selected.case_details?.occurred_at : null) };
      if (dialog === 'edit') await operate('edit', payload); else { const result = await api(`cases?player_id=${encodeURIComponent(profile.player_id)}`, payload); selectCase(result.id); refresh(); }
    }} />}
    {['note', 'resolve', 'dismiss'].includes(dialog) && <FormDialog title={{ note: copy("Notiz hinzufügen"), resolve: copy("Entscheidung dokumentieren"), dismiss: copy("Vorfall verwerfen") }[dialog]}
      fields={[{ name: 'text', label: dialog === 'note' ? copy("Notiz") : copy("Begründung"), required: true, multiline: true, max: dialog === 'note' ? 8000 : 2000 }]} onClose={() => setDialog(null)}
      onSave={values => operate({ note: 'note', resolve: 'resolved', dismiss: 'dismissed' }[dialog], values)} />}
    {dialog === 'link' && <FormDialog title={copy("Link als Beleg sichern")} onClose={() => setDialog(null)}
      fields={[{ name: 'title', label: copy("Titel"), required: true, max: 180 }, { name: 'url', label: copy("HTTPS-Link oder YouTube-Link"), type: 'url', required: true, max: 2048 },
        { name: 'description', label: copy("Beschreibung"), multiline: true }, { name: 'start_seconds', label: copy("Start in Sekunden (optional)"), type: 'number' }, { name: 'end_seconds', label: copy("Ende in Sekunden (optional)"), type: 'number' }]}
      onSave={async v => { await api(`cases/${selected.id}/evidence`, { ...v, kind: 'link', start_seconds: v.start_seconds === '' ? null : Number(v.start_seconds), end_seconds: v.end_seconds === '' ? null : Number(v.end_seconds) }); refresh(); }} />}
    {dialog === 'action' && <FormDialog title={copy("Ausgeführte Maßnahme verknüpfen")} onClose={() => setDialog(null)}
      fields={[{ name: 'action_id', label: copy("Maßnahme aus der Spielerhistorie"), required: true,
        options: Object.fromEntries((profile.received_actions || []).filter(a => a.id).map(a => [a.id, `${date(a.time)} · ${actionTypeLabel(a.action_type)} · ${a.by} · ${a.reason || ''}`])) }]}
      onSave={v => operate('action_reference', { action_id: Number(v.action_id) })}>
      <Alert severity="info">{copy("Neue Maßnahmen lassen sich über die Spieleraktionen ausführen. Hier wird ausschließlich der gespeicherte Ausführungsbeleg zugeordnet.")}</Alert>
    </FormDialog>}
    {(dialog === 'upload' || dialog?.resume) && <UploadDialog caseId={selected?.id} pending={dialog?.resume} quota={quota.data} onClose={() => setDialog(null)} onSaved={refresh} />}
    {dialog === 'logs' && <LogCaptureDialog caseId={selected.id} playerId={profile.player_id} onClose={() => setDialog(null)} onSaved={refresh} />}
    {dialog?.remove && <FormDialog title={copy("Originalbeleg entfernen")} fields={[{ name: 'reason', label: copy("Grund für die Entfernung"), multiline: true, required: true, max: 2000 }]}
      onClose={() => setDialog(null)} saveLabel={copy("Beleg entfernen")} onSave={async v => { await api(`evidence/${dialog.remove.id}/remove`, v); refresh(); }}><Alert severity="warning">{copy("Der Beleg wird unzugänglich und aus dem Speicher entfernt. Eintrag und Begründung bleiben in der Fallchronik erhalten.")}</Alert></FormDialog>}
    {media && <MediaDialog item={media} rights={rights} onClose={() => setMedia(null)} />}
  </Stack>;
}
