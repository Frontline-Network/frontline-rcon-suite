import {
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { scores } from "./zones.mjs";

export function ScoreButtons({ value, onChange, label, multiple = false }) {
  return (
    <Stack gap={0.7}>
      <Typography variant="body2" fontWeight={650}>
        {label}
      </Typography>
      <ToggleButtonGroup
        aria-label={label}
        size="small"
        exclusive={!multiple}
        value={value}
        onChange={(_, v) => {
          if (v !== null) onChange(v);
        }}
        fullWidth
        color="primary"
      >
        {scores.map((score) => (
          <ToggleButton
            key={score}
            value={score}
            sx={{
              px: 0.2,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {score}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}

export function Dropdown({ label, value, onChange, options }) {
  return (
    <TextField
      fullWidth
      select
      size="small"
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map(([id, text]) => (
        <MenuItem key={id} value={id}>
          {text}
        </MenuItem>
      ))}
    </TextField>
  );
}
