import PhoneTask from "@/components/shared/PhoneTask";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import {PhoneSegments} from "@/components/shared/PhoneControls";
import { copy, evidenceLocale, evidenceLabels } from './copy';
import { useId, useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Collapse, Divider, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { ExpandMore, FilterList, FolderOpen } from '@mui/icons-material';
import { Link as RouterLink } from 'react-router-dom';
import { filterEvidence } from './utils.mjs';
import StorageUsage from './StorageUsage';
import { groupEvidenceByCase } from './collection-data.mjs';
import { recordMenuListSx } from './layout';

const kinds = evidenceLabels({ image: 'Screenshots', video: 'Videos', link: 'Links', log: 'Protokolle' });
const calendarDate = value => new Date(`${value}T00:00:00Z`).toLocaleDateString(evidenceLocale(), { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });

export default function EvidenceCollection({ items, loading, error, quota, gallery }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [author, setAuthor] = useState('');
  const [from, setFrom] = useState('');
  const [till, setTill] = useState('');
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const phone=useAuroraPhone();
  const filtersActive = !!(search.trim() || type || author.trim() || from || till);
  const extraCount = [author.trim(), from, till].filter(Boolean).length;
  const invalidRange = !!(from && till && from > till);
  const filtered = useMemo(() => filterEvidence(items, { search: search.trim(), type, author: author.trim(), from, till }), [items, search, type, author, from, till]);
  const groups = useMemo(() => groupEvidenceByCase(filtered, copy), [filtered, evidenceLocale()]);
  const reset = () => { setSearch(''); setType(''); setAuthor(''); setFrom(''); setTill(''); };

  return <Stack data-testid="evidence-collection" gap={phone?1.5:3} sx={{ minWidth: 0, containerType: 'inline-size', containerName: 'evidence-collection' }}>
{!phone&&    <Typography color="text.secondary" sx={{ maxWidth: '75ch' }}>{copy("Belege dieses Spielers, nach Vorfall geordnet.")}</Typography>}

    {loading ? <Typography role="status" color="text.secondary">{copy("Belege werden geladen …")}</Typography>
      : error ? <Typography role="status" color="text.secondary">{copy("Belege können gerade nicht angezeigt werden.")}</Typography>
        : <>
          {(items.length > 0 || filtersActive) && <Stack component="section" aria-label={copy("Beweise filtern")} gap={2}>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 2, maxWidth: 1120,
              '@container evidence-collection (min-width: 720px)': { gridTemplateColumns: 'minmax(0,1fr) 200px auto', alignItems: 'start' } }}>
<Box sx={phone?{display:"flex",gap:1,alignItems:"center"}:{display:"contents"}}>              <TextField label={copy("Belege suchen")} value={search} onChange={event => setSearch(event.target.value)} fullWidth />
{phone&&<PhoneTask compact title={copy("Weitere Filter")} icon={<FilterList/>} active={extraCount>0}>              <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 2, pt: 1, maxWidth: 1120,
                '@container evidence-collection (min-width: 720px)': { gridTemplateColumns: 'minmax(0,1fr) 200px 200px' } }}>
                <TextField label={copy("Einreicher")} value={author} onChange={event => setAuthor(event.target.value)} />
                <TextField type="date" label={copy("Hinzugefügt ab")} slotProps={{ inputLabel: { shrink: true } }} value={from} onChange={event => setFrom(event.target.value)} />
                <TextField type="date" label={copy("Hinzugefügt bis")} error={invalidRange} slotProps={{ inputLabel: { shrink: true } }} value={till} onChange={event => setTill(event.target.value)} />
              </Box></PhoneTask>}</Box>
              {phone?<PhoneSegments label={copy("Dateityp")} value={type} onChange={setType} options={[{value:"",label:copy("Alle Typen (")+items.length+")"},...Object.entries(kinds).filter(([value])=>items.some(item=>item.kind===value)||type===value).map(([value,label])=>({value,label}))]}/>: <TextField select label={copy("Dateityp")} value={type} onChange={event => setType(event.target.value)} fullWidth slotProps={{ inputLabel: { shrink: true } }}
                SelectProps={{ displayEmpty: true, MenuProps: { MenuListProps: { sx: recordMenuListSx } } }}>
                <MenuItem value="">{copy("Alle Typen (")}{items.length})</MenuItem>
                {Object.entries(kinds).map(([value, name]) => <MenuItem key={value} value={value}>{name} ({items.filter(item => item.kind === value).length})</MenuItem>)}
              </TextField>}
{!phone&&              <Button startIcon={<FilterList />} endIcon={<ExpandMore sx={{ transform: expanded ? 'rotate(180deg)' : 'none' }} />}
                aria-expanded={expanded} aria-controls={`${id}-filters`} onClick={() => setExpanded(open => !open)} sx={{ justifySelf: 'start', minHeight: 44 }}>{copy("Weitere Filter")}{extraCount ? ` (${extraCount})` : ''}
              </Button>}
            </Box>
{!phone&&            <Collapse in={expanded} id={`${id}-filters`} sx={{ '&.MuiCollapse-hidden': { display: 'none' } }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 2, pt: 1, maxWidth: 1120,
                '@container evidence-collection (min-width: 720px)': { gridTemplateColumns: 'minmax(0,1fr) 200px 200px' } }}>
                <TextField label={copy("Einreicher")} value={author} onChange={event => setAuthor(event.target.value)} />
                <TextField type="date" label={copy("Hinzugefügt ab")} slotProps={{ inputLabel: { shrink: true } }} value={from} onChange={event => setFrom(event.target.value)} />
                <TextField type="date" label={copy("Hinzugefügt bis")} error={invalidRange} slotProps={{ inputLabel: { shrink: true } }} value={till} onChange={event => setTill(event.target.value)} />
              </Box>
            </Collapse>}
            {!!extraCount && <Stack direction="row" flexWrap="wrap" gap={1} aria-label={copy("Aktive Zusatzfilter")}>
              {!!author.trim() && <Chip label={copy('Einreicher: {{author}}', { author: author.trim() })} onDelete={() => setAuthor('')} />}
              {!!from && <Chip label={copy('Ab {{date}}', { date: calendarDate(from) })} onDelete={() => setFrom('')} />}
              {!!till && <Chip label={copy('Bis {{date}}', { date: calendarDate(till) })} onDelete={() => setTill('')} />}
            </Stack>}
            {invalidRange && <Alert severity="error">{copy("Bitte prüfe den Zeitraum: Das Enddatum liegt vor dem Startdatum.")}</Alert>}
          </Stack>}

          {((!phone&&items.length > 0) || filtersActive) && <Stack direction="row" alignItems="center" flexWrap="wrap" gap={2}>
            <Typography role="status" variant="body2">{invalidRange ? copy("Zeitraum prüfen") : filtersActive ? copy(items.length === 1 ? '{{shown}} von {{total}} Eintrag' : '{{shown}} von {{total}} Einträgen', { shown: filtered.length.toLocaleString(evidenceLocale()), total: items.length.toLocaleString(evidenceLocale()) }) : `${filtered.length} ${filtered.length === 1 ? copy("Eintrag") : copy("Einträge")}`}</Typography>
            {!invalidRange && !!filtered.length && <Typography variant="caption" color="text.secondary">{copy("Neueste zuerst")}</Typography>}
            {filtersActive && <Button onClick={reset}>{copy("Filter zurücksetzen")}</Button>}
          </Stack>}

          {!invalidRange && (groups.length ? <Stack gap={4} divider={<Divider />}>
            {groups.map((group, index) => <Stack component="section" key={group.caseId ?? 'unassigned'} aria-labelledby={`${id}-case-${index}`} gap={phone?1:2} sx={{ minWidth: 0 }}>
              <Stack direction="row" alignItems="center" flexWrap="wrap" gap={phone?1:2}>
                <Typography component="h3" variant="h6" id={`${id}-case-${index}`} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{group.title}</Typography>
                <Typography variant="caption" color="text.secondary">{group.items.length} {group.items.length === 1 ? copy("Eintrag") : copy("Einträge")}</Typography>
                {group.caseId !== null && <Button component={RouterLink} to={`../cases?case=${encodeURIComponent(group.caseId)}`} aria-label={copy("Vorfall öffnen: {{value0}}", {value0: group.title})}>{copy("Vorfall öffnen")}</Button>}
              </Stack>
              {gallery(group.items, { collection: true })}
            </Stack>)}
          </Stack> : <Stack component="section" gap={2} sx={{ py: 2, alignItems: 'flex-start', maxWidth: '65ch' }}>
            <Typography component="h3" variant="h6">{filtersActive ? copy("Keine passenden Belege") : copy("Noch keine Belege")}</Typography>
            <Typography color="text.secondary">{filtersActive ? copy("Für diese Auswahl wurden keine Einträge gefunden. Passe die Filter an oder setze sie zurück.") : copy("Screenshots, Videos, Links und Protokollauszüge sicherst du im zugehörigen Vorfall.")}</Typography>
            {filtersActive ? <Button variant="outlined" onClick={reset}>{copy("Alle Belege anzeigen")}</Button>
              : <Button component={RouterLink} to="../cases" variant="outlined" startIcon={<FolderOpen />}>{copy("Vorfälle öffnen")}</Button>}
          </Stack>)}
        </>}
    <StorageUsage quota={quota} />
  </Stack>;
}
