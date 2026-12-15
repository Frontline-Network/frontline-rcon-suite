import { Stack, useMediaQuery } from "@mui/material";
import { ControlledTextInput } from "@/components/form/core/ControlledTextInput";
import { useTemplates } from "@/hooks/useTemplates";
import { TemplatePicker } from "./TemplatePicker";
import { useTranslation } from "react-i18next";

export const MessageField = ({
  control,
  errors,
  setValue,
  recipientName,
  onTemplate,
  original,
  reviewing,
  children,
}) => {
  const { t } = useTranslation();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));
  const options = useTemplates("message");
  const error = errors.message;
  const hasError = !!error;

  return (
    <>
      <Stack
        gap={compact ? 2 : 1}
        direction={compact ? "column-reverse" : "column"}
      >
        <ControlledTextInput
          error={hasError}
          name={"message"}
          label={t(original ? "playerLanguages.original" : "fields.message")}
          control={control}
          rules={{ required: t("fields.messageRequired") }}
          helperText={
            hasError
              ? error.message
              : t(
                  reviewing
                    ? "playerLanguages.draft.review"
                    : "fields.messageHelp"
                )
          }
          multiline
          minRows={compact ? 3 : original ? 3 : 5}
          maxRows={compact ? 6 : undefined}
          sx={{
            "& .MuiInputBase-root": { fontSize: { xs: 16, md: "inherit" } },
          }}
          fullWidth
        />
        <TemplatePicker
          {...options}
          id="saved-messages-select"
          label={t("fields.savedMessages")}
          heading={
            recipientName && t("mobileLive.recipient", { name: recipientName })
          }
          onChange={(content) => {
            onTemplate?.();
            setValue("message", content, {
              shouldTouch: true,
              shouldDirty: true,
              shouldValidate: true,
            });
          }}
        />
      </Stack>
      {children?.(options.templates)}
    </>
  );
};
