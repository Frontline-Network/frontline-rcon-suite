import { copy, evidenceLocale, evidenceLabels } from './copy';
import { useId, useState } from 'react';
import { Add, MoreVert, AttachFile, LinkOutlined, DescriptionOutlined, Download } from '@mui/icons-material';
import { Autocomplete, Box, Button, Chip, Divider, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { evidenceUrl } from './api';
import { bytes, categories, statuses, utcTime } from './utils.mjs';
import { recordMenuListSx } from './layout';
import { useAuth } from '@/hooks/useAuth';

const title = c => c.case_details?.title || c.reason || copy("Vorfall ohne Titel");
const date = value => Number.isFinite(utcTime(value))
  ? new Date(utcTime(value)).toLocaleString(evidenceLocale(), { dateStyle: 'medium', timeStyle: 'short' })
  : copy("Nicht aufgezeichnet");
const eventLabels = evidenceLabels({
  case_created: 'Vorfall angelegt', case_promoted: 'Dauerhaft übernommen', case_edited: 'Fall bearbeitet', case_note: 'Notiz',
  evidence_added: 'Beleg hinzugefügt', evidence_verified: 'Original gesichert', evidence_removed: 'Beleg entfernt',
  evidence_cleanup_complete: 'Entfernung abgeschlossen', case_exported: 'Fall exportiert', action_reference: 'Maßnahme verknüpft',
  case_action_linked: 'Maßnahme verknüpft',
  resolved: 'Abgeschlossen', dismissed: 'Verworfen', claim: 'Übernommen', unclaim: 'Freigegeben', reopen: 'Wieder geöffnet',
  action: 'Maßnahme ausgeführt', action_failed: 'Maßnahme fehlgeschlagen',
});

function chronologyGroups(events) {
  const groups = new Map();
  // Keep the complete audit order, including entries without a usable timestamp.
  // Keep the complete audit order, including entries without a usable timestamp.
  for (const event of [...events].reverse()) {
    const timestamp = utcTime(event.created_at);
    const day = Number.isFinite(timestamp)
      ? new Date(timestamp).toLocaleDateString(evidenceLocale(), { dateStyle: 'long' })
      : copy("Datum nicht aufgezeichnet");
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(event);
  }
  return [...groups.entries()];
}

function EventPayload({ payload }) {
  if (!payload || typeof payload !== 'object') {
    return payload ? <Typography variant="body2">{String(payload)}</Typography> : null;
  }
  const text = [...new Set([payload.text, payload.reason, payload.title, payload.note]
    .filter(value => typeof value === 'string' && value.trim()))];
  const action = payload.action && typeof payload.action === 'object' ? payload.action : null;
  const additionalDetails = Object.keys(payload).some(key => !['text', 'reason', 'title', 'note'].includes(key));
  return <Stack gap={0.75} sx={{ minWidth: 0 }}>
    {text.map((value, index) => <Typography key={index} variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{value}</Typography>)}
    {action && <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
        {action.action_type || copy("Gespeicherte Maßnahme")}{action.by ? ` · ${action.by}` : ''}{action.time ? ` · ${date(action.time)}` : ''}
      </Typography>
      {action.reason && <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{action.reason}</Typography>}
    </Box>}
    {payload.details?.title && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{payload.details.title}</Typography>}
    {payload.evidence_id && <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{copy("Beleg-ID:")}{' '}{payload.evidence_id}</Typography>}
    {Array.isArray(payload.source_log_ids) && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{copy("Gesicherte Protokollzeilen:")}{' '}{payload.source_log_ids.join(', ')}</Typography>}
    {additionalDetails && <Box component="details" sx={{ minWidth: 0 }}>
      <Typography component="summary" variant="body2" color="text.secondary" sx={{ cursor: 'pointer', minHeight: 44, display: 'list-item', alignContent: 'center', width: 'fit-content', maxWidth: '100%' }}>{copy("Vollständiger Eintrag")}</Typography>
      <Box component="pre" sx={{ m: 0, py: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'monospace', fontSize: '0.875rem', lineHeight: 1.5 }}>{JSON.stringify(payload, null, 2)}</Box>
    </Box>}
  </Stack>;
}

function CaseFact({ label, children }) {
  return <Box sx={{ minWidth: 0 }}>
    <Typography component="dt" variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>{label}</Typography>
    <Typography component="dd" variant="body2" fontWeight={600} sx={{ m: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
  </Box>;
}

export default function CaseWorkspace({ cases, selected, selectCase, rights, setDialog, operate, gallery, quota }) {
  const { permissions } = useAuth() ?? {};
  const canViewLogs = Boolean(permissions?.is_superuser || permissions?.permissions?.some(entry => entry.permission === 'can_view_historical_logs'));
  const [menu, setMenu] = useState(null);
  const [addMenu, setAddMenu] = useState(null);
  const headingId = useId();
  const evidenceHeadingId = useId();
  const chronologyHeadingId = useId();
  const choose = dialog => { setMenu(null); setAddMenu(null); setDialog(dialog); };
  const run = operation => { setMenu(null); operate(operation).catch(() => {}); };
  const active = selected && ['new', 'claimed'].includes(selected.status);
  if (!selected) return <Stack gap={1} sx={{ py: 3 }}>
    <Typography variant="h6" component="h3">{copy("Keine Vorfälle dokumentiert")}</Typography>
    <Typography variant="body2" color="text.secondary">{copy("Dokumentierte Ereignisse mit ihren Notizen und Belegen erscheinen hier.")}</Typography>
  </Stack>;
  const evidence = (selected.evidence || []).map(item => ({ ...item, caseTitle: title(selected) }));
  const readyCount = evidence.filter(item => item.state === 'ready').length;
  const groups = chronologyGroups(selected.events || []);

  return <Box data-testid="player-case-workspace" sx={{ containerType: 'inline-size', containerName: 'player-case-workspace', minWidth: 0 }}>
    {cases.length > 1 && <Autocomplete
      options={cases} value={selected} disableClearable autoHighlight
      getOptionLabel={title} isOptionEqualToValue={(option, value) => option.id === value.id}
      filterOptions={(options, { inputValue }) => options.filter(c => `${title(c)} ${c.reason || ''}`.toLocaleLowerCase('de-DE').includes(inputValue.trim().toLocaleLowerCase('de-DE')))}
      onChange={(_, value) => { if (value) selectCase(value.id); }}
      noOptionsText={copy("Keine passenden Vorfälle.")}
      openText={copy("Vorfälle anzeigen")} closeText={copy("Auswahl schließen")}
      renderInput={params => <TextField {...params} label={copy("Vorfall auswählen oder suchen")} helperText={copy("{{value0}} dokumentierte Vorfälle", {value0: cases.length})} />}
      renderOption={({ key, ...optionProps }, incident) => <Box component="li" key={incident.id} {...optionProps} sx={{ minHeight: 60, overflowWrap: 'anywhere' }}>
        <Stack gap={0.5} sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: '1.0625rem', fontWeight: 600, overflowWrap: 'anywhere' }}>{title(incident)}</Typography>
          <Typography color="text.secondary" sx={{ fontSize: '.875rem' }}>{copy(statuses[incident.status] || incident.status)} · {date(incident.updated_at)}</Typography>
        </Stack>
      </Box>}
      sx={{ maxWidth: 640, mb: 3, '& .MuiInputBase-root': { minHeight: 44 }, '& .MuiAutocomplete-input': { minWidth: '0 !important' } }}
    />}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 3, alignItems: 'start',
      '@container player-case-workspace (min-width: 900px)': { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)', columnGap: 4 } }}>
      <Stack spacing={3} sx={{ minWidth: 0 }}>

        <Stack component="section" aria-labelledby={headingId} spacing={2.5} sx={{ minWidth: 0 }}>
          <Stack gap={1.5}>
            <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" gap={1.5}>
              <Typography id={headingId} variant="h6" component="h3" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{title(selected)}</Typography>
              <Chip size="small" label={copy(statuses[selected.status] || selected.status)} color={selected.status === 'new' ? 'warning' : 'default'} sx={{ flexShrink: 0 }} />
              {(rights.manage || rights.export) && <IconButton aria-label={copy("Weitere Vorfallaktionen")} aria-haspopup="menu" aria-expanded={!!menu}
                onClick={e => setMenu(e.currentTarget)} sx={{ width: 44, height: 44 }}><MoreVert /></IconButton>}
            </Stack>
            <Typography variant="body2" color="text.secondary">{copy(categories[selected.case_details?.category]) || copy("Meldung")}{' '}{copy("· Server")}{' '}{selected.server_number}</Typography>
          </Stack>

          {selected.reason && <Stack gap={0.5} sx={{ maxWidth: '70ch', minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary">{copy("Beschreibung")}</Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected.reason}</Typography>
          </Stack>}
        </Stack>

        <Menu anchorEl={addMenu} open={!!addMenu} onClose={() => setAddMenu(null)}
          MenuListProps={{ sx: recordMenuListSx }}>
          {[['upload', copy("Screenshot oder Video"), AttachFile], ['link', copy("Link oder YouTube"), LinkOutlined], ...(canViewLogs ? [['logs', copy("Protokollauszug"), DescriptionOutlined]] : [])].map(([action, text, Icon]) =>
            <MenuItem key={action} onClick={() => choose(action)} sx={{ minHeight: 44 }}><ListItemIcon><Icon fontSize="small" /></ListItemIcon><ListItemText>{text}</ListItemText></MenuItem>)}
        </Menu>
        <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}
          MenuListProps={{ sx: recordMenuListSx }}>
          {rights.manage && [
            <MenuItem key="edit" onClick={() => choose('edit')}>{copy("Vorfall bearbeiten")}</MenuItem>,
            <MenuItem key="action" onClick={() => choose('action')}>{copy("Maßnahme verknüpfen")}</MenuItem>,
            !selected.case_details && <MenuItem key="promote" onClick={() => run('promote')}>{copy("Als dauerhaften Fall übernehmen")}</MenuItem>,
            selected.status === 'new' && <MenuItem key="claim" onClick={() => run('claim')}>{copy("Übernehmen")}</MenuItem>,
            selected.status === 'claimed' && <MenuItem key="unclaim" onClick={() => run('unclaim')}>{copy("Freigeben")}</MenuItem>,
            <MenuItem key="status" onClick={() => active ? choose('resolve') : run('reopen')}>{active ? copy("Abschließen") : copy("Wieder öffnen")}</MenuItem>,
          ]}
          {rights.export && rights.manage && <Divider />}
          {rights.export && <MenuItem component="a" href={evidenceUrl(`cases/${selected.id}/export`)} onClick={() => setMenu(null)}><ListItemIcon><Download fontSize="small" /></ListItemIcon>{copy("Fall exportieren")}</MenuItem>}
          {rights.export && <MenuItem component="a" href={evidenceUrl(`cases/${selected.id}/export?format=html`)} target="_blank" rel="noopener" onClick={() => setMenu(null)}>{copy("Bericht öffnen")}</MenuItem>}
          {rights.manage && active && <Divider />}
          {rights.manage && active && <MenuItem onClick={() => choose('dismiss')} sx={{ color: 'error.main' }}>{copy("Vorfall verwerfen")}</MenuItem>}
        </Menu>

        <Divider />
        <Stack component="section" aria-labelledby={evidenceHeadingId} spacing={2}>
          <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap">
            <Typography id={evidenceHeadingId} variant="h6" component="h3">{copy("Belege")}{' '}<Typography component="span" variant="body2" color="text.secondary">· {readyCount}</Typography></Typography>
            {rights.upload && <Button variant="contained" startIcon={<Add />} onClick={e => setAddMenu(e.currentTarget)}
              aria-haspopup="menu" aria-expanded={!!addMenu} sx={{ minHeight: 44 }}>{copy("Beleg hinzufügen")}</Button>}
          </Stack>
          {evidence.length ? gallery(evidence, { compact: true }) : <Stack gap={0.75} sx={{ py: 1 }}>
            <Typography variant="body2">{copy("Noch keine Belege hinterlegt.")}</Typography>
            <Typography variant="body2" color="text.secondary">{copy("Screenshots, Videos, Links und gesicherte Protokollauszüge zu diesem Vorfall erscheinen hier.")}</Typography>
          </Stack>}
          {quota && <Typography variant="caption" color="text.secondary">{copy("Beweisspeicher gesamt:")}{' '}{bytes(quota.used)} / {bytes(quota.quota)}</Typography>}
        </Stack>
      </Stack>
      <Stack component="aside" aria-label={copy("Fallinformationen und Chronik")} spacing={3} sx={{ minWidth: 0, borderTop: '1px solid', borderColor: 'divider', pt: 3,
        '@container player-case-workspace (min-width: 900px)': { borderTop: 0, pt: 0, borderLeft: '1px solid', borderColor: 'divider', pl: 4 } }}>
        <Stack component="section" aria-label={copy("Fallinformationen")} spacing={2}>
          <Typography variant="h6" component="h3">{copy("Fallinformationen")}</Typography>
          <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2 }}>
            <CaseFact label={copy("Zuständig")}>{selected.assigned_to || copy("Noch nicht zugewiesen")}</CaseFact>
            <CaseFact label={copy("Ereigniszeit")}>{date(selected.case_details?.occurred_at)}</CaseFact>
            <CaseFact label={copy("Zuletzt aktualisiert")}>{date(selected.updated_at)}</CaseFact>
          </Box>
        </Stack>
        <Divider />
        <Stack component="section" aria-labelledby={chronologyHeadingId} spacing={2.5}>
          <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap">
            <Typography id={chronologyHeadingId} variant="h6" component="h3">{copy("Fallchronik")}</Typography>
            {rights.manage && <Button variant="outlined" onClick={() => choose('note')} sx={{ minHeight: 44 }}>{copy("Notiz hinzufügen")}</Button>}
          </Stack>
          {groups.length ? groups.map(([day, entries]) => <Stack key={day} gap={1.5}>
            <Typography component="h4" variant="body2" color="text.secondary" fontWeight={600}>{day}</Typography>
            <Stack component="ol" divider={<Divider component="li" aria-hidden="true" />} sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {entries.map((event, index) => <Box component="li" key={event.id ?? `${day}-${index}`} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 1, py: 1.5, '&:first-of-type': { pt: 0 } }}>
                <Stack direction="row" gap={1} flexWrap="wrap" sx={{ minWidth: 0 }}>
                  <Typography component="time" variant="caption" color="text.secondary"
                    dateTime={Number.isFinite(utcTime(event.created_at)) ? new Date(utcTime(event.created_at)).toISOString() : undefined}>
                    {Number.isFinite(utcTime(event.created_at))
                      ? new Date(utcTime(event.created_at)).toLocaleTimeString(evidenceLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : copy("Zeit nicht aufgezeichnet")}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{event.actor || copy("Autor nicht aufgezeichnet")}</Typography>
                </Stack>
                <Stack gap={0.75} sx={{ minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={600}>{eventLabels[event.event_type] || event.event_type}</Typography>
                  <EventPayload payload={event.payload} />
                </Stack>
              </Box>)}
            </Stack>
          </Stack>) : <Typography variant="body2" color="text.secondary">{copy("Noch keine Änderungen dokumentiert.")}</Typography>}
        </Stack>
      </Stack>
    </Box>
  </Box>;
}
