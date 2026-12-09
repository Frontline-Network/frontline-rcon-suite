// Scoped to player-record content. The profile shell and approved overview keep their own styles.
export const recordContentSx = {
  width: '100%', minWidth: 0, containerType: 'inline-size', containerName: 'player-record-content',
  '& .MuiTypography-body1, & .MuiTypography-body2': { fontSize: '1.0625rem', lineHeight: 1.45 },
  '& .MuiTypography-caption': { fontSize: '.875rem', lineHeight: 1.45 },
  '& .MuiTypography-h5': { fontSize: '1.75rem', lineHeight: 1.25, fontWeight: 650 },
  '& .MuiTypography-h6': { fontSize: '1.5rem', lineHeight: 1.3, fontWeight: 650 },
  '& .MuiTypography-root': { overflowWrap: 'anywhere' },
  '@container player-record-content (max-width: 300px)': {
    '& .MuiTypography-h5': { fontSize: '1.375rem' },
    '& .MuiTypography-h6': { fontSize: '1.25rem' },
  },
  '& .MuiButton-root': { fontSize: '1rem', minHeight: 44, overflowWrap: 'anywhere' },
  '& .MuiIconButton-root': { minWidth: 44, minHeight: 44 },
  '& .MuiInputBase-root, & .MuiInputLabel-root': { fontSize: '1rem', minWidth: 0 },
  '& .MuiSelect-select': { whiteSpace: 'normal', overflowWrap: 'anywhere' },
  '& .MuiChip-root': { height: 28, maxHeight: 'none !important', fontSize: '.875rem', maxWidth: '100%' },
};

export const recordDialogSx = {
  ...recordContentSx,
  width: 'calc(100% - 32px)', m: 2,
  containerType: 'normal', containerName: 'none',
  '& .MuiDialogTitle-root': { fontSize: '1.5rem', lineHeight: 1.3, overflowWrap: 'anywhere' },
  '@media (max-width: 400px)': { '& .MuiDialogTitle-root': { fontSize: '1.125rem', lineHeight: 1.4 } },
  '& .MuiDialogContent-root': { minWidth: 0, overflowX: 'hidden' },
  '& .MuiDialogActions-root': { flexWrap: 'wrap', gap: 1, p: 2 },
};

export const recordMenuListSx = {
  '& .MuiMenuItem-root': { minHeight: 44, fontSize: '1rem', whiteSpace: 'normal', overflowWrap: 'anywhere' },
  '& .MuiListItemText-primary': { fontSize: '1rem' },
};
