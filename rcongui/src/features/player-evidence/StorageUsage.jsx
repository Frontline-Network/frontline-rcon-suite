import { Alert, Button, LinearProgress, Stack, Typography } from '@mui/material';
import { copy, evidenceLocale } from './copy';
import { bytes } from './utils.mjs';
import { useQueryClient } from '@tanstack/react-query';

export default function StorageUsage({ quota }) {
  const client = useQueryClient();
  if (!quota) return null;
  const formatBytes = value => bytes(value, { locale: evidenceLocale(), unit: copy('GB') });
  const full = quota.used >= quota.quota;
  return <Stack component="section" aria-label={copy('Beweisspeicher')} gap={1} sx={{ minWidth: 0 }}>
    <Typography variant="body2">{copy('Beweisspeicher gesamt:')}{' '}{formatBytes(quota.used)} / {formatBytes(quota.quota)}</Typography>
    <LinearProgress variant="determinate" value={Math.min(100, Math.max(0, 100 * quota.used / quota.quota))} aria-label={copy('Speicherverbrauch')} />
    {quota.included != null && quota.additional != null && <Typography variant="caption" color="text.secondary">
      {copy('Inklusive: {{included}} · Zugekauft: {{additional}}', { included: formatBytes(quota.included), additional: formatBytes(quota.additional) })}
    </Typography>}
    {full && <Alert severity="warning">{copy('Das Speicherkontingent ist ausgeschöpft. Vorhandene Belege bleiben abrufbar. Neue Uploads sind nach einer Speichererweiterung oder dem Entfernen von Belegen wieder möglich.')}</Alert>}
    <Typography variant="caption" color="text.secondary">{copy('Das Kontingent gilt gemeinsam für alle RCONs deines Kundenkontos.')}</Typography>
    {quota.purchase_enabled === true && <>
      <Typography variant="caption" color="text.secondary">{copy('Zusatzspeicher buchst du mit Prepaid-Laufzeit auf fln.gg.')}</Typography>
      <Button component="a" href="https://fln.gg/mein-konto/game-hosting/" target="_blank" rel="noopener noreferrer" sx={{ alignSelf: 'flex-start' }}>{copy('Speicher auf fln.gg erweitern')}</Button>
    </>}
    <Button onClick={() => client.invalidateQueries({ queryKey: ['evidence-quota'] })} sx={{ alignSelf: 'flex-start' }}>{copy('Speicherstand aktualisieren')}</Button>
  </Stack>;
}
