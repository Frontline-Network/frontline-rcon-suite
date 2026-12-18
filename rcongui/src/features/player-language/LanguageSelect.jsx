import { Autocomplete, TextField } from "@mui/material";
import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { Stack, Typography } from "@mui/material";
import ISO6391 from "iso-639-1";
import { useTranslation } from "react-i18next";
export default function LanguageSelect({
  value,
  onChange,
  disabled,
  helperText,
  label: fieldLabel,
  exclude = [],
}) {
  const { t, i18n } = useTranslation();
  const names = new Intl.DisplayNames([i18n.resolvedLanguage || "en"], {
    type: "language",
  });
  const label = (code) =>
    code === "de+en" ? t("playerLanguages.bilingual") : names.of(code) || code;
  const codes = [
    ...new Set(
      ["de+en", "de", "en", "fr", ...ISO6391.getAllCodes(), value].filter(
        Boolean
      )
    ),
  ].filter((code) => !exclude.includes(code));
  const phone = useAuroraPhone();
  if (phone)
    return (
      <Stack gap={0.75}>
        <MobileSectionPicker
          field
          label={fieldLabel || t("playerLanguages.language")}
          value={value}
          options={codes.map((code) => ({
            value: code,
            label: label(code),
            search: code,
          }))}
          onSelect={onChange}
          disabled={disabled}
        />
        {helperText && (
          <Typography variant="caption" color="text.secondary">
            {helperText}
          </Typography>
        )}
      </Stack>
    );
  return (
    <Autocomplete
      options={codes}
      value={value || null}
      disabled={disabled}
      disableClearable
      openText={t("common.openOptions")}
      closeText={t("common.closeOptions")}
      noOptionsText={t("common.noResults")}
      getOptionLabel={label}
      onChange={(_, code) => onChange(code)}
      renderInput={(params) => (
        <TextField
          {...params}
          label={fieldLabel || t("playerLanguages.language")}
          helperText={helperText}
        />
      )}
    />
  );
}
