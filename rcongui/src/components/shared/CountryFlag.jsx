import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { getName } from "country-list";

const toFlagEmoji = (country) => {
  const code = String(country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return "🏳️";
  return String.fromCodePoint(
    ...[...code].map((character) => 0x1f1a5 + character.charCodeAt(0))
  );
};

export const CountryFlag = ({ country, ...props }) => {
  const { t, i18n } = useTranslation();
  const code = String(country ?? "").trim().toUpperCase();
  let countryName = getName(code) || country || t("common.unknown");
  if (/^[A-Z]{2}$/.test(code)) {
    try {
      countryName = new Intl.DisplayNames([i18n.resolvedLanguage || "en"], { type: "region" }).of(code) || countryName;
    } catch { /* Preserve unknown region codes as received. */ }
  }
  return (
    <Box
      component="span"
      role="img"
      aria-label={countryName}
      title={countryName}
      sx={{
        display: "inline-flex",
        width: 20,
        minWidth: 20,
        height: 14,
        alignItems: "center",
        justifyContent: "center",
        fontSize: 14,
        lineHeight: 1,
      }}
      {...props}
    >
      {toFlagEmoji(country)}
    </Box>
  );
};
