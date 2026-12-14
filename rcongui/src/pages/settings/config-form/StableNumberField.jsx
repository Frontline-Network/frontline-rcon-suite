import useAuroraPhone from "@/hooks/useAuroraPhone";
import { Box, IconButton } from "@mui/material";
import { Add, Remove } from "@mui/icons-material";
import { phonePanel } from "@/components/shared/PhoneControls";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TextField } from "@mui/material";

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
    const initial = draftProps.draft.trim() ? Number(draftProps.draft) : 0;
    const adjust = (sign) => {
      const next = Math.max(
        htmlInputProps?.min ?? -Infinity,
        Math.min(htmlInputProps?.max ?? Infinity, initial + step * sign)
      );
      return (
        <IconButton
          type="button"
          aria-label={
            (label || textFieldProps.name || "") + " " + (sign > 0 ? "+" : "−")
          }
          disabled={disabled || !Number.isFinite(next) || next === initial}
          onClick={() => onChange(next)}
          sx={{
            bgcolor: "action.selected",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: "12px !important",
            minWidth: 52,
            height: 50,
          }}
        >
          {sign > 0 ? <Add /> : <Remove />}
        </IconButton>
      );
    };
    return (
      <Box sx={{ ...phonePanel, p: 1.75, width: "100%" }}>
        {label && <Box sx={{ fontWeight: 700, fontSize: 17 }}>{label}</Box>}
        {helperText && (
          <Box color="text.secondary" sx={{ fontSize: 14, mb: 1 }}>
            {helperText}
          </Box>
        )}
        <Box
          sx={{
            display: "grid",
            alignItems: "center",
            gridTemplateColumns: "auto minmax(0,1fr) auto",
            gap: 1,
            mt: 1,
          }}
        >
          {adjust(-1)}
          <TextField
            {...textFieldProps}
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
            sx={{
              "& input": {
                fontSize: "clamp(20px,7vw,32px) !important",
                fontWeight: 700,
                textAlign: "center",
                p: 0.5,
                MozAppearance: "textfield",
              },
              "& input::-webkit-inner-spin-button": {
                WebkitAppearance: "none",
              },
              "& fieldset:not(.Mui-error fieldset)": {
                borderColor: "transparent",
              },
              "& .Mui-focused fieldset": {
                borderColor: "primary.main !important",
              },
            }}
          />
          {adjust(1)}
        </Box>
      </Box>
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
