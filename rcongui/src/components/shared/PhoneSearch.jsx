import { Box, IconButton, InputBase } from "@mui/material";
import { CloseRounded, SearchRounded } from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import { mobileSearch } from "./AuroraMapHeader";

export default function PhoneSearch({
  label,
  value,
  onChange,
  disabled,
  end,
  sx,
  name,
  autoFocus = false,
}) {
  const { t } = useTranslation();
  return (
    <Box
      sx={{
        ...mobileSearch,
        display: "flex",
        gap: 1,
        alignItems: "center",
        pl: 1.25,
        pr: 0.25,
        minWidth: 0,
        ...sx,
      }}
    >
      {name ? (
        <IconButton
          type="submit"
          disabled={disabled}
          aria-label={t("common.search")}
          sx={{ ml: -1, width: 44, height: 44 }}
        >
          <SearchRounded />
        </IconButton>
      ) : (
        <SearchRounded color="action" fontSize="small" />
      )}
      <InputBase
        autoFocus={autoFocus}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        sx={{ flex: 1, minWidth: 0, fontSize: 16 }}
        placeholder={label}
        inputProps={{ "aria-label": label, enterKeyHint: "search" }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (name) event.target.form?.requestSubmit();
            event.target.blur();
          }
        }}
      />
      {value && (
        <IconButton
          type="button"
          aria-label={t("common.reset")}
          disabled={disabled}
          onClick={() => onChange("")}
          sx={{ width: 44, height: 44 }}
        >
          <CloseRounded fontSize="small" />
        </IconButton>
      )}
      {end}
    </Box>
  );
}
