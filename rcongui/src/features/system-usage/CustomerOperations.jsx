import { Box, LinearProgress, ListItem, Stack, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { useGlobalStore } from '@/stores/global-state';
import { cmd } from '@/utils/fetchUtils';
import { evidenceRequest } from '@/features/player-evidence/api';
import { bytes } from '@/features/player-evidence/utils.mjs';

export default function CustomerOperations() {
  const { t, i18n } = useTranslation();
  const { permissions } = useAuth();
  const server = useGlobalStore(state => state.serverState?.server_number);
  const identity = [server, permissions?.user_name];
  const health = useQuery({ queryKey: ['instance-status', ...identity], queryFn: cmd.GET_INSTANCE_STATUS,
    refetchInterval: 30000, retry: false, refetchIntervalInBackground: false });
  const capabilities = useQuery({ queryKey: ['evidence-capabilities', ...identity],
    queryFn: ({ signal }) => evidenceRequest('capabilities', undefined, signal), staleTime: 60000, retry: false });
  const quota = useQuery({ queryKey: ['evidence-quota', ...identity], enabled: capabilities.data?.enabled === true,
    queryFn: ({ signal }) => evidenceRequest('quota', undefined, signal), refetchInterval: 60000,
    retry: false, refetchIntervalInBackground: false });
  const stale = health.data?.generated_at && Date.now() - Date.parse(health.data.generated_at) > 90000;
  const state = health.isLoading ? 'loading' : health.isError || stale ? 'unknown' : health.data?.overall_state || 'unknown';
  const formatBytes = value => bytes(value, { locale: i18n.resolvedLanguage, unit: t('customerOperations.unit') });
  const storageState = capabilities.isLoading ? 'loading' : capabilities.isError ? 'unavailable' : !capabilities.data?.configured && !capabilities.data?.enabled
    ? 'notEnabled' : !capabilities.data?.enabled ? 'noAccess' : quota.isLoading ? 'loading' : 'unavailable';
  const validQuota = capabilities.data?.enabled && !quota.isError && Number.isFinite(quota.data?.used)
    && Number.isFinite(quota.data?.quota) && quota.data.quota > 0;
  return <ListItem disableGutters sx={{ display: 'block' }} data-testid="customer-operations">
    <Stack gap={1.25}>
      <Box component="section" aria-label={t('customerOperations.status')}>
        <Typography variant="caption" color="primary.light">{t('customerOperations.status')}</Typography>
        <Typography variant="body2" role="status" data-testid="instance-operating-state"
          color={state === 'healthy' ? 'success.main' : state === 'offline' ? 'error.main' : 'text.secondary'}>
          {t(`customerOperations.states.${state}`)}
        </Typography>
      </Box>
      <Box component="section" aria-label={t('customerOperations.evidenceStorage')}>
        <Typography variant="caption" color="primary.light">{t('customerOperations.evidenceStorage')}</Typography>
        <Typography variant="body2">{validQuota
          ? `${formatBytes(quota.data.used)} / ${formatBytes(quota.data.quota)}`
          : t(`customerOperations.${storageState}`)}</Typography>
        {validQuota && <>
          <LinearProgress aria-label={t('customerOperations.evidenceStorage')} variant="determinate"
            value={Math.min(100, Math.max(0, 100 * quota.data.used / quota.data.quota))} sx={{ my: .75 }} />
          <Typography variant="caption" color="text.secondary">{t('customerOperations.sharedStorage')}</Typography>
        </>}
      </Box>
    </Stack>
  </ListItem>;
}
