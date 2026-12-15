import {
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Typography,
} from "@mui/material";
import { PhoneSegments } from "@/components/shared/PhoneControls";
import useAuroraPhone from "@/hooks/useAuroraPhone";

export default function LiveSettingChoice({
  id,
  label,
  options,
  value,
  disabled,
  onChange,
}) {
  const phone = useAuroraPhone();
  if (phone)
    return (
      <Box>
        <Typography sx={{ fontWeight: 600, mb: 0.75 }}>{label}</Typography>
        <PhoneSegments
          label={label}
          options={options.map(([value, label]) => ({
            value,
            label,
            disabled,
          }))}
          value={value}
          onChange={onChange}
        />
      </Box>
    );
  return (
    <FormControl fullWidth size="small" disabled={disabled}>
      <InputLabel id={id}>{label}</InputLabel>
      <Select
        labelId={id}
        label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([id, text]) => (
          <MenuItem key={id} value={id}>
            {text}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}
