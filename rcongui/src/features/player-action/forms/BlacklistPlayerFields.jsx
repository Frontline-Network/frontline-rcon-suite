import { playerEditorError } from "@/hooks/player-editor-errors.mjs";
import { TimePickerButtons } from "@/components/shared/TimePickerButtons";
import { ExpirationField } from "../fields/ExpirationField";
import { ReasonField } from "../fields/ReasonField";
import { Alert, Box, Button, Stack, useMediaQuery } from "@mui/material";
import dayjs from "dayjs";
import { ControlledSelect } from "@/components/form/core/ControlledSelect";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

const presetTimes = [
  [2, "hours"],
  [1, "day"],
  [1, "week"],
  [1, "month"],
];

export const BlacklistPlayerFormFields = ({
  control,
  errors,
  setValue,
  getValues,
  contextData,
  setError,
  contextError,
  recipientName,
}) => {
  const { t } = useTranslation();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));
  const expiresAt = getValues()?.expires_at;

  useEffect(() => {
    if (contextError) {
      setError("blacklist_id", {
        message: playerEditorError(contextError, t, "errors.requestFailed"),
      });
    }
  }, [contextError, setError, t]);

  const hasDefault = contextData?.blacklists?.some(
    (list) => String(list.id) === "0"
  );
  useEffect(() => {
    if (hasDefault && !getValues("blacklist_id")) setValue("blacklist_id", "0");
  }, [getValues, hasDefault, setValue]);

  return (
    <Stack gap={compact ? 2 : 3}>
      <ControlledSelect
        control={control}
        errors={errors}
        name={"blacklist_id"}
        label={t("records.blacklists.list")}
        required={true}
        defaultValue={hasDefault ? "0" : ""}
        inputProps={{ "aria-label": t("records.blacklists.list") }}
        rules={{ required: t("records.blacklists.list") }}
        options={
          contextData?.blacklists?.map((blacklist) => ({
            label: `${blacklist.name} - ${t(
              `records.blacklists.syncMethods.${blacklist.sync}`,
              { defaultValue: blacklist.sync }
            )}`,
            value: String(blacklist.id),
          })) ?? []
        }
      />
      {expiresAt !== null ? (
        <ExpirationField name="expires_at" control={control} errors={errors} />
      ) : (
        <>
          <Alert severity="info">
            {t("records.blacklists.indefiniteNotice")}
          </Alert>
          <input type="hidden" name="expires_at" value={null} />
        </>
      )}
      <Box
        sx={
          compact
            ? {
                display: "grid",
                gridTemplateColumns: "repeat(2,minmax(0,1fr))",
                gap: 1,
              }
            : {}
        }
      >
        {presetTimes.map(([amount, unit], index) =>
          compact ? (
            <Button
              type="button"
              key={unit}
              variant="outlined"
              onClick={() =>
                setValue("expires_at", dayjs().add(amount, unit), {
                  shouldTouch: true,
                  shouldValidate: true,
                })
              }
            >
              {amount} {t(`common.timeUnits.${unit}`, { count: amount })}
            </Button>
          ) : (
            <TimePickerButtons
              key={unit + index}
              amount={amount}
              unit={unit}
              expirationTimestamp={getValues()?.expires_at ?? dayjs()}
              setExpirationTimestamp={(value) => {
                // shouldValidate is needed to trigger rerendering
                // so the getValues()?.expires_at is updated
                setValue("expires_at", value, {
                  shouldTouch: true,
                  shouldValidate: true,
                });
              }}
            />
          )
        )}
        <Button
          variant="outlined"
          size="small"
          color="secondary"
          style={{ display: "block", width: "100%", gridColumn: "1 / -1" }}
          onClick={() =>
            setValue("expires_at", null, {
              shouldTouch: true,
              shouldValidate: true,
            })
          }
        >
          {t("records.blacklists.neverExpires")}
        </Button>
      </Box>
      <ReasonField
        ban
        recipientName={recipientName}
        control={control}
        errors={errors}
        setValue={setValue}
        helperText={t("fields.blacklistReasonHelp")}
      />
    </Stack>
  );
};
