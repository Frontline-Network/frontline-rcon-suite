import useAuroraPhone from "@/hooks/useAuroraPhone";
import { Box, IconButton } from "@mui/material";
import { Add, Remove } from "@mui/icons-material";
import { useId } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TextField } from "@mui/material";

// Both generated and guided settings keep their own validation and drafts.
// The same touch control is used for limits, intervals and player counts.
export function PhoneNumberRow({
  id,
  label,
  stepLabel = label,
  hint,
  value,
  min,
  max,
  step = 1,
  disabled,
  onStep,
  children,
  error,
}) {
  const adjust = (sign) => {
    const current = Number(value);
    const next = Math.max(
      min ?? -Infinity,
      Math.min(max ?? Infinity, current + sign * step)
    );
    return (
      <IconButton
        type="button"
        aria-label={stepLabel + (sign > 0 ? " +" : " −")}
        disabled={disabled || !Number.isFinite(next) || next === current}
        onClick={() => onStep(next)}
        sx={{
          minWidth: 46,
          height: 46,
          color: "primary.main",
          bgcolor: "action.selected",
          borderRadius: "50% !important",
        }}
      >
        {sign > 0 ? <Add /> : <Remove />}
      </IconButton>
    );
  };
  return (
    <Box
      sx={{
        width: "100%",
        py: 1.5,
        borderBottom: "1px solid",
        borderColor: "divider",
      }}
    >
      <Box
        component="label"
        htmlFor={id}
        sx={{ display: "block", fontSize: 16, fontWeight: 700 }}
      >
        {label}
      </Box>
      {hint && (
        <Box color="text.secondary" sx={{ fontSize: 14, mt: 0.25 }}>
          {hint}
        </Box>
      )}
      <Box
        sx={{
          mt: 1,
          display: "grid",
          gap: 1,
          alignItems: "center",
          gridTemplateColumns: "auto minmax(0,1fr) auto",
          "& .MuiInputBase-root": { borderRadius: "12px !important" },
          "&& .MuiFormControl-root": { m: 0 },
          "& input": {
            fontSize: "21px !important",
            fontWeight: 700,
            textAlign: "center",
            p: 0.5,
            MozAppearance: "textfield",
          },
          "& input::-webkit-inner-spin-button": { WebkitAppearance: "none" },
          "& fieldset:not(.Mui-error fieldset)": { borderColor: "transparent" },
          "& .Mui-focused fieldset": { borderColor: "primary.main !important" },
        }}
      >
        {adjust(-1)}
        {children}
        {adjust(1)}
      </Box>
      {error && (
        <Box role="alert" sx={{ mt: 0.5, color: "error.main", fontSize: 14 }}>
          {error}
        </Box>
      )}
    </Box>
  );
}

const toDraft = (value) =>
  value === undefined || value === null ? "" : String(value);

const parseDraft = (draft, integer, min, max) => {
  const trimmed = draft.trim();
  if (!trimmed) return undefined;

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return null;
  if (integer && !Number.isInteger(parsed)) return null;
  if (min !== undefined && parsed < Number(min)) return null;
  if (max !== undefined && parsed > Number(max)) return null;
  return parsed;
};

export const useStableNumberDraft = ({
  value,
  integer,
  min,
  max,
  requiredValue = false,
  onChange,
  onValidityChange,
}) => {
  const [draft, setDraft] = useState(() => toDraft(value));
  const [focused, setFocused] = useState(false);
  const invalid = useMemo(() => {
    const parsed = parseDraft(draft, integer, min, max);
    return parsed === null || (requiredValue && parsed === undefined);
  }, [draft, integer, max, min, requiredValue]);

  useEffect(() => {
    if (!focused) setDraft(toDraft(value));
  }, [focused, value]);

  useEffect(() => {
    onValidityChange?.(!invalid);
  }, [invalid, onValidityChange]);

  const commit = useCallback(
    (nextDraft) => {
      const parsed = parseDraft(nextDraft, integer, min, max);
      if (parsed !== null) onChange(parsed);
    },
    [integer, max, min, onChange]
  );

  const handleChange = useCallback(
    (event) => {
      const nextDraft = event.target.value;
      setDraft(nextDraft);

      // Keep empty and incomplete number strings local while the operator is
      // typing. Otherwise a controlled input restores the persisted value
      // between Backspace and the next digit.
      if (nextDraft.trim()) commit(nextDraft);
    },
    [commit]
  );

  const handleBlur = useCallback(() => {
    setFocused(false);
    commit(draft);
  }, [commit, draft]);

  return {
    draft,
    invalid,
    onBlur: handleBlur,
    onChange: handleChange,
    onFocus: () => setFocused(true),
  };
};

export default function StableNumberField({
  value,
  integer = true,
  withStepper = true,
  requiredValue = false,
  invalidHelperText,
  onChange,
  onValidityChange,
  ...textFieldProps
}) {
  const phone = useAuroraPhone();
  const fieldId = useId();
  const htmlInputProps =
    textFieldProps.slotProps?.htmlInput ?? textFieldProps.inputProps;
  const draftProps = useStableNumberDraft({
    value,
    integer,
    min: htmlInputProps?.min,
    max: htmlInputProps?.max,
    requiredValue,
    onChange,
    onValidityChange,
  });

  if (phone && integer && withStepper && !textFieldProps.multiline) {
    const { label, helperText, disabled } = textFieldProps;
    const step = Number(htmlInputProps?.step) || 1;
    const id = textFieldProps.id || fieldId;
    return (
      <PhoneNumberRow
        id={id}
        label={label || textFieldProps.name}
        stepLabel={htmlInputProps?.["aria-label"] || label || textFieldProps.name}
        hint={helperText}
        value={draftProps.draft}
        min={htmlInputProps?.min}
        max={htmlInputProps?.max}
        step={step}
        onStep={onChange}
        disabled={disabled}
      >
        <TextField
          {...textFieldProps}
          id={id}
          type="number"
          label={null}
          helperText={draftProps.invalid ? invalidHelperText : null}
          slotProps={{
            ...textFieldProps.slotProps,
            htmlInput: {
              ...htmlInputProps,
              "aria-label":
                htmlInputProps?.["aria-label"] ||
                (typeof label === "string" ? label : textFieldProps.name),
              inputMode: htmlInputProps?.min >= 0 ? "numeric" : undefined,
            },
          }}
          value={draftProps.draft}
          error={textFieldProps.error || draftProps.invalid}
          onFocus={draftProps.onFocus}
          onChange={draftProps.onChange}
          onBlur={draftProps.onBlur}
        />
      </PhoneNumberRow>
    );
  }
  return (
    <TextField
      {...textFieldProps}
      type="number"
      value={draftProps.draft}
      error={textFieldProps.error || draftProps.invalid}
      helperText={
        draftProps.invalid
          ? invalidHelperText ?? textFieldProps.helperText
          : textFieldProps.helperText
      }
      onFocus={draftProps.onFocus}
      onChange={draftProps.onChange}
      onBlur={draftProps.onBlur}
    />
  );
}
