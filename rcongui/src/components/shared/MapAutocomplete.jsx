import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { useTranslation } from "react-i18next";
import { getMapLayerImageSrc } from "@/pages/settings/maps/objectives/helpers";
import { Autocomplete, Box, TextField } from "@mui/material";

export default function MapAutocomplete({
  options,
  selected,
  onSelect,
  label = "Select a map",
  showLabel = true,
}) {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  if (phone)
    return (
      <MobileSectionPicker
        field={showLabel && !!selected}
        searchable
        label={label}
        value={selected}
        onSelect={onSelect}
        options={[
          ...(selected ? [{ value: "", label: t("common.reset") }] : []),
          ...options.map((map) => ({
            value: map.id,
            label: map.pretty_name || map.name,
            search: map.id,
            icon: (
              <img
                loading="lazy"
                src={getMapLayerImageSrc(map)}
                alt=""
                width="50"
                height="36"
                style={{ objectFit: "cover", borderRadius: 7 }}
              />
            ),
          })),
        ]}
      />
    );
  return (
    <Autocomplete
      fullWidth
      options={options}
      getOptionLabel={(option) => option?.pretty_name ?? option?.name ?? ""}
      value={options.find((map) => map.id === selected) || null}
      onChange={(event, newValue) => {
        const newMapId = newValue?.id || "";
        onSelect(newMapId);
      }}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      renderInput={(params) => (
        <TextField {...params} label={label} fullWidth />
      )}
      renderOption={(props, option) => (
        <Box
          component="li"
          sx={{ "& > img": { mr: 2, flexShrink: 0 } }}
          {...props}
        >
          <img
            loading="lazy"
            width="40"
            height="24"
            src={getMapLayerImageSrc(option)}
            alt={option?.pretty_name || option?.name}
            style={{ objectFit: "cover", borderRadius: "2px" }}
          />
          {option?.pretty_name || option?.name}
        </Box>
      )}
    />
  );
}
