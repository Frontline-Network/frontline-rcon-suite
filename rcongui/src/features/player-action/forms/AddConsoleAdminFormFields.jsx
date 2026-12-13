import { playerEditorError } from '@/hooks/player-editor-errors.mjs';
import { ControlledSelect } from "@/components/form/core/ControlledSelect";
import { Stack } from "@mui/material";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

export const AddConsoleAdminFormFields = ({
  contextData,
  control,
  setError,
  contextError,
}) => {
  const { t } = useTranslation();
  useEffect(() => {
    if (contextError) {
      setError("role", { message: playerEditorError(contextError, t, 'errors.requestFailed') });
    }
  }, [contextError, setError, t]);

  return (
    <Stack spacing={2}>
      <ControlledSelect
        control={control}
        name="role"
        label={t("fields.adminGroups")}
        rules={{ required: true }}
        options={contextData?.admin_groups?.map((groupName) => ({
          label: groupName,
          value: groupName,
        }))}
      />
    </Stack>
  );
};
