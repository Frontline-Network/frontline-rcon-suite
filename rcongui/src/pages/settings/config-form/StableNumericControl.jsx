import useAuroraPhone from "@/hooks/useAuroraPhone";
import { IconButton, Box } from "@mui/material";
import { Add, Remove } from "@mui/icons-material";
import { phonePanel } from "@/components/shared/PhoneControls";
import { memo } from "react";
import { isIntegerControl, isNumberControl, rankWith } from "@jsonforms/core";
import { withJsonFormsControlProps } from "@jsonforms/react";
import {
  MaterialInputControl,
  useInputComponent,
} from "@jsonforms/material-renderers";
import { useStableNumberDraft } from "./StableNumberField";

const StableNumericInput = memo(function StableNumericInput(props) {
  const {
    className,
    data,
    enabled,
    handleChange,
    id,
    isValid,
    label,
    path,
    schema,
    uischema,
  } = props;
  const InputComponent = useInputComponent();
  const integer = schema?.type === "integer";
  const draftProps = useStableNumberDraft({
    value: data,
    integer,
    onChange: (value) => handleChange(path, value),
  });

  const phone = useAuroraPhone();
  if (phone && integer) {
    const stepper = (sign) => {
      const next = Math.max(
        schema.minimum ?? -Infinity,
        Math.min(schema.maximum ?? Infinity, Number(draftProps.draft) + sign)
      );
      return (
        <IconButton
          type="button"
          disabled={!enabled || !Number.isFinite(next) || next === data}
          aria-label={label + (sign > 0 ? " +" : " −")}
          onClick={() => handleChange(path, next)}
          sx={{
            minWidth: 50,
            height: 48,
            bgcolor: "action.selected",
            borderRadius: "12px !important",
          }}
        >
          {sign > 0 ? <Add /> : <Remove />}
        </IconButton>
      );
    };
    return (
      <Box
        sx={{
          ...phonePanel,
          display: "grid",
          alignItems: "center",
          gridTemplateColumns: "auto minmax(0,1fr) auto",
          p: 1.5,
          gap: 1.5,
          width: "100%",
        }}
      >
        {stepper(-1)}
        <InputComponent
          type="number"
          label={label}
          value={draftProps.draft}
          id={id}
          disabled={!enabled}
          error={!isValid}
          fullWidth
          onFocus={draftProps.onFocus}
          onChange={draftProps.onChange}
          onBlur={draftProps.onBlur}
          inputProps={{
            "aria-label": label,
            min: schema.minimum,
            max: schema.maximum,
            step: 1,
          }}
          sx={{
            "& input": {
              fontWeight: 700,
              fontSize: "25px !important",
              textAlign: "center",
              py: 1,
            },
            "& input::-webkit-inner-spin-button": { WebkitAppearance: "none" },
          }}
        />
        {stepper(1)}
      </Box>
    );
  }
  return (
    <InputComponent
      type="number"
      label={label}
      value={draftProps.draft}
      onFocus={draftProps.onFocus}
      onChange={draftProps.onChange}
      onBlur={draftProps.onBlur}
      className={className}
      id={id}
      disabled={!enabled}
      autoFocus={uischema?.options?.focus}
      inputProps={{
        min: schema?.minimum,
        max: schema?.maximum,
        step: integer ? 1 : schema?.multipleOf || "any",
      }}
      fullWidth
      error={!isValid}
    />
  );
});

const StableNumericControl = (props) => (
  <MaterialInputControl {...props} input={StableNumericInput} />
);

export const stableIntegerControlTester = rankWith(3, isIntegerControl);
export const stableNumberControlTester = rankWith(3, isNumberControl);

export const stableNumericControlRenderer =
  withJsonFormsControlProps(StableNumericControl);
