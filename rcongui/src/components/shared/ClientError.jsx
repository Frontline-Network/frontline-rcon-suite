import { Alert, AlertTitle, Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { clientErrorContent } from "./client-error-content.mjs";

/** Display understandable feedback while keeping server diagnostics available. */
export function ClientError({ error }) {
  const { t } = useTranslation();
  const { message, diagnostic } = clientErrorContent(error, t);
  return (
    <Alert severity="error">
      <AlertTitle>{t("common.error")}</AlertTitle>
      <Typography variant="body2">{message}</Typography>
      {(error?.name || error?.command || diagnostic) && (
        <Box component="details" sx={{ mt: 1 }}>
          <Box component="summary" sx={{ cursor: 'pointer' }}>{t("errors.technicalDetails")}</Box>
          {error?.name && <Typography variant="body2">{error.name}</Typography>}
          {error?.command && <Typography variant="body2">{t("errors.command")}: {error.command}</Typography>}
          {diagnostic && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{diagnostic}</Typography>}
        </Box>
      )}
    </Alert>
  );
}
