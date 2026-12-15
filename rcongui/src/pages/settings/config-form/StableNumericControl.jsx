import useAuroraPhone from "@/hooks/useAuroraPhone";
import { Box } from "@mui/material";
import { memo } from "react";
import { isIntegerControl, isNumberControl, rankWith } from "@jsonforms/core";
import { withJsonFormsControlProps } from "@jsonforms/react";
import {
  MaterialInputControl,
  useInputComponent,
} from "@jsonforms/material-renderers";
import { PhoneNumberRow, useStableNumberDraft } from "./StableNumberField";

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

  if (props.compact && integer) {
    if (!props.visible) return null;
    const unit = /_sec(s|onds)?$/.test(path)
      ? "s"
      : /_min(s|utes)?$/.test(path)
      ? "min"
      : "";
    return (
      <PhoneNumberRow
        id={id}
        label={label}
        value={draftProps.draft}
        min={schema.minimum}
        max={schema.maximum}
        disabled={!enabled}
        onStep={(next) => handleChange(path, next)}
        error={props.errors}
      >
        <Box
          sx={{ minWidth: 0, display: "flex", alignItems: "center", gap: 0.75 }}
        >
          <InputComponent
            type="number"
            label={null}
            value={draftProps.draft}
            id={id}
            disabled={!enabled}
            error={Boolean(props.errors)}
            fullWidth
            onFocus={draftProps.onFocus}
            onChange={draftProps.onChange}
            onBlur={draftProps.onBlur}
            inputProps={{
              "aria-label": label,
              inputMode: schema.minimum >= 0 ? "numeric" : undefined,
              min: schema.minimum,
              max: schema.maximum,
              step: 1,
            }}
          />
          {unit && (
            <Box
              component="span"
              sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
              color="text.secondary"
            >
              {unit}
            </Box>
          )}
        </Box>
      </PhoneNumberRow>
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

function StableNumericControl(props) {
  const phone = useAuroraPhone();
  if (phone && props.schema?.type === "integer")
    return <StableNumericInput {...props} compact />;
  return <MaterialInputControl {...props} input={StableNumericInput} />;
}

export const stableIntegerControlTester = rankWith(3, isIntegerControl);
export const stableNumberControlTester = rankWith(3, isNumberControl);

export const stableNumericControlRenderer =
  withJsonFormsControlProps(StableNumericControl);
