import useAuroraPhone from "@/hooks/useAuroraPhone";
import { Box, Button, Stack, useMediaQuery } from "@mui/material";
import { ControlledTextInput } from "@/components/form/core/ControlledTextInput";
import { TemplatePicker } from "./TemplatePicker";
import { useTemplates } from "@/hooks/useTemplates";
import { useTranslation } from "react-i18next";

export const ReasonField = ({
  control,
  errors,
  setValue,
  setFocus,
  action,
  recipientName,
  ban = false,
  helperText,
}) => {
  const { t } = useTranslation();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));
  const phone = useAuroraPhone();
  const kick = phone && recipientName && action?.safety?.command === "kick";
  const messageLabel = t("mobileLive.recipient", { name: recipientName });
  const options = useTemplates("reason");
  const error = errors.reason;
  const hasError = !!error;

  return (
    <>
      <Stack
        gap={kick ? 1 : compact ? 2 : 1}
        direction={compact ? "column-reverse" : "column"}
      >
        <Box sx={{ display: kick ? "block" : "contents" }}>
          {kick && (
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              gap={1}
            >
              <Box sx={{ overflowWrap: "anywhere", fontWeight: 500 }}>
                {messageLabel}
              </Box>
              <Button type="button" onClick={() => setFocus("reason")}>
                {t("common.edit")}
              </Button>
            </Stack>
          )}
          <ControlledTextInput
            error={hasError}
            name={"reason"}
            label={kick ? undefined : t("fields.reason")}
            inputProps={kick ? { "aria-label": messageLabel } : undefined}
            control={control}
            rules={{ required: t("fields.reasonRequired") }}
            helperText={
              hasError
                ? error.message
                : kick
                ? undefined
                : helperText ?? t("fields.messageHelp")
            }
            multiline
            minRows={kick ? 2 : compact ? 3 : 5}
            maxRows={compact ? 6 : undefined}
            sx={{
              "& .MuiInputBase-root": {
                fontSize: { xs: 16, md: "inherit" },
                ...(kick && {
                  bgcolor: "background.paper",
                  minHeight: "clamp(84px, 13dvh, 132px)",
                  alignItems: "flex-start",
                  borderRadius: "12px !important",
                }),
              },
            }}
            fullWidth
          />
        </Box>
        <Box sx={{ display: kick ? "block" : "contents" }}>
          {kick && (
            <Box sx={{ mb: 1, fontWeight: 500 }}>{t("fields.reason")}</Box>
          )}
          <TemplatePicker
            reasonTitle={
              kick
                ? "mobileLive.kickReasonTitle"
                : phone && ban
                ? "mobileLive.banReasonTitle"
                : undefined
            }
            {...options}
            id="saved-reasons-select"
            label={t("fields.savedReasons")}
            heading={
              recipientName && `${t("fields.reason")} · ${recipientName}`
            }
            onChange={(content) => {
              setValue("reason", content, {
                shouldTouch: true,
                shouldDirty: true,
                shouldValidate: true,
              });
            }}
          />
        </Box>
      </Stack>
    </>
  );
};
