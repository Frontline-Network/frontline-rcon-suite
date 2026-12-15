import { Add, Remove } from "@mui/icons-material";
import { IconButton, Box, OutlinedInput } from "@mui/material";

export default function PhoneNumberStepper({
  min,
  max,
  step = 1,
  disabled,
  label,
  value,
  onChange,
}) {
  const changeBy = (direction) => {
    const current = Number(value);
    const next = Math.min(max, Math.max(min, current + step * direction));
    return (
      <IconButton
        type="button"
        disabled={disabled || next === current || !Number.isFinite(next)}
        onClick={() => onChange(next)}
        aria-label={label + (direction > 0 ? " +" : " −")}
        sx={{
          width: 50,
          height: 50,
          bgcolor: "action.selected",
          borderRadius: "12px !important",
        }}
      >
        {direction > 0 ? <Add /> : <Remove />}
      </IconButton>
    );
  };
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "auto minmax(0,1fr) auto",
        gap: 1,
      }}
    >
      {changeBy(-1)}
      <OutlinedInput
        type="number"
        disabled={disabled}
        value={value}
        error={
          value === "" || value < min || value > max || !Number.isInteger(value)
        }
        inputProps={{
          min,
          max,
          step,
          inputMode: "numeric",
          "aria-label": label,
        }}
        onChange={(event) =>
          onChange(event.target.value === "" ? "" : Number(event.target.value))
        }
        sx={{
          "& input": {
            fontWeight: 700,
            fontSize: "23px !important",
            textAlign: "center",
            p: 0.5,
          },
          "& input::-webkit-inner-spin-button": {
            WebkitAppearance: "none",
          },
        }}
      />
      {changeBy(1)}
    </Box>
  );
}
