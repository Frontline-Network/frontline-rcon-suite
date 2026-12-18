import { useState } from "react";
import { Alert, Box, Stack, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import LanguageSelect from "@/features/player-language/LanguageSelect";
import { playerLanguageLabel } from "@/features/player-language/profile-labels.mjs";

const common = ["de", "en", "fr"];

export default function CampaignTranslations({ translations = {}, enabled, onChange }) {
  const { t, i18n } = useTranslation();
  const [extra, setExtra] = useState([]);
  const codes = [...new Set([...common, ...Object.keys(translations), ...extra])];
  const filled = Object.keys(translations).filter((code) => translations[code].trim());
  const update = (code, value) => {
    const next = { ...translations };
    if (value) next[code] = value;
    else delete next[code];
    if (!common.includes(code) && !extra.includes(code)) setExtra([...extra, code]);
    onChange(next);
  };
  return (
    <Box component="details" sx={{ "& summary": { cursor: "pointer", py: 1 } }}>
      <Typography component="summary" variant="subtitle2">
        {t("settings.campaigns.directTranslations")}
        {filled.length > 0 && ` · ${filled.join(" / ").toUpperCase()}`}
      </Typography>
      <Stack gap={2} sx={{ pt: 1 }}>
        {enabled === false && (
          <Alert severity="warning">{t("settings.campaigns.routingDisabled")}</Alert>
        )}
        <Typography variant="body2" color="text.secondary">
          {t("settings.campaigns.translationHelp")}
        </Typography>
        {codes.map((code) => (
          <TextField
            key={code}
            label={playerLanguageLabel(code, i18n.resolvedLanguage, t)}
            multiline
            minRows={2}
            fullWidth
            value={translations[code] ?? ""}
            onChange={(event) => update(code, event.target.value)}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
          />
        ))}
        {filled.length < 32 && (
          <LanguageSelect
            key={codes.join("-")}
            label={t("settings.campaigns.addLanguage")}
            value={null}
            exclude={["de+en", ...codes]}
            onChange={(code) => setExtra([...extra, code])}
          />
        )}
      </Stack>
    </Box>
  );
}
