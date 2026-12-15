import { Button, Stack } from "@mui/material";
import { mobilePrimary } from "@/components/shared/AuroraMapHeader";
import MobileSheet from "@/components/shared/MobileSheet";

export default function RecordFilterSheet({
  title,
  open,
  onClose,
  clearLabel,
  onClear,
  applyLabel,
  busy,
  formId,
  container,
  children,
}) {
  return (
    <MobileSheet
      open={open}
      onClose={onClose}
      title={title}
      container={container}
      keepMounted={Boolean(container)}
      footer={
        <Stack direction="row" gap={1} sx={{ px: 0.5 }}>
          <Button
            type="button"
            variant="outlined"
            color="inherit"
            disabled={busy}
            onClick={onClear}
            sx={{ flex: 1, minWidth: 0 }}
          >
            {clearLabel}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="contained"
            sx={{ ...mobilePrimary, flex: 1.35, minWidth: 0, minHeight: 52 }}
            disabled={busy}
            onClick={onClose}
          >
            {applyLabel}
          </Button>
        </Stack>
      }
    >
      <Stack spacing={1.75} sx={{ px: 1, py: 1 }}>
        {children}
      </Stack>
    </MobileSheet>
  );
}
