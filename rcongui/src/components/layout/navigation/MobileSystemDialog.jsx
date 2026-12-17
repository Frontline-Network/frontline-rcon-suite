import { useId } from 'react';
import { Dialog, DialogTitle, DialogContent, IconButton, List } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useTranslation } from 'react-i18next';
import SystemUsage from '../sidebar/SystemUsage';
import ConnectionStatus from '../sidebar/ConnectionStatus';

export default function MobileSystemDialog({ onClose }) {
  const { t } = useTranslation();
  const title = useId();
  return <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby={title}>
    <DialogTitle id={title}>{t('sidebar.system')}
      <IconButton aria-label={t('common.close')} onClick={onClose} sx={{ float: 'right' }}>
        <CloseRoundedIcon />
      </IconButton>
    </DialogTitle>
    <DialogContent><List><ConnectionStatus /><SystemUsage /></List></DialogContent>
  </Dialog>;
}
