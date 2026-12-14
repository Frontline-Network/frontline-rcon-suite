import { Stack, useMediaQuery } from "@mui/material";
import { ControlledTextInput } from "@/components/form/core/ControlledTextInput";
import { TemplatePicker } from "./TemplatePicker";
import { useTemplates } from "@/hooks/useTemplates";
import { useTranslation } from "react-i18next";

export const ReasonField = ({
  control,
  errors,
  setValue,
  recipientName,
  helperText,
}) => {
  const { t } = useTranslation();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));
  const options = useTemplates("reason");
  const error = errors.reason;
  const hasError = !!error;

  return (
    <>
      <Stack
        gap={compact ? 2 : 1}
        direction={compact ? "column-reverse" : "column"}
      >
        <ControlledTextInput
          error={hasError}
          name={"reason"}
          label={t("fields.reason")}
          control={control}
          rules={{ required: t("fields.reasonRequired") }}
          helperText={
            hasError ? error.message : helperText ?? t("fields.messageHelp")
          }
          multiline
          minRows={compact ? 3 : 5}
          maxRows={compact ? 6 : undefined}
          sx={{
            "& .MuiInputBase-root": { fontSize: { xs: 16, md: "inherit" } },
          }}
          fullWidth
        />
        <TemplatePicker
          {...options}
          id="saved-reasons-select"
          label={t("fields.savedReasons")}
          heading={recipientName && `${t("fields.reason")} · ${recipientName}`}
          onChange={(content) => {
            setValue("reason", content, {
              shouldTouch: true,
              shouldDirty: true,
              shouldValidate: true,
            });
          }}
        />
      </Stack>
    </>
  );
};
