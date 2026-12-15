import PhoneTask from "@/components/shared/PhoneTask";
import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import {
  Alert,
  Autocomplete,
  Box,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import GavelOutlinedIcon from "@mui/icons-material/GavelOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import NotificationsNoneOutlinedIcon from "@mui/icons-material/NotificationsNoneOutlined";
import RuleOutlinedIcon from "@mui/icons-material/RuleOutlined";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { useTranslation } from "react-i18next";
import { getAllRoles } from "@/constants/roles";
import PlayerFlagPicker from "./PlayerFlagPicker";
import StableNumberField from "./StableNumberField";
import ConfigOperationModeControl from "./ConfigOperationModeControl";

const sectionIcons = {
  operation: <PowerSettingsNewIcon fontSize="small" />,
  exemptions: <ShieldOutlinedIcon fontSize="small" />,
  detection: <VisibilityOutlinedIcon fontSize="small" />,
  actions: <GavelOutlinedIcon fontSize="small" />,
  notifications: <NotificationsNoneOutlinedIcon fontSize="small" />,
};

const cardSx = {
  border: "1px solid",
  borderColor: "divider",
  bgcolor: "background.default",
  borderRadius: 0,
};

function SectionHeader({ section, translationRoot }) {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  if (phone)
    return section === "operation" ? null : (
      <Typography variant="body2" color="text.secondary">
        {t(`${translationRoot}.sections.${section}.description`)}
      </Typography>
    );
  return (
    <Stack direction="row" spacing={1.25} alignItems="flex-start">
      <Box data-theme-surface="control"
        sx={{
          display: "grid",
          placeItems: "center",
          width: 38,
          height: 38,
          flex: "0 0 auto",
          color: "primary.main",
          bgcolor: "action.selected",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 0,
        }}
      >
        {sectionIcons[section] || <RuleOutlinedIcon fontSize="small" />}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography component="h2" variant="h6" fontWeight={850}>
          {t(`${translationRoot}.sections.${section}.title`)}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
          {t(`${translationRoot}.sections.${section}.description`)}
        </Typography>
      </Box>
    </Stack>
  );
}

const normalizeType = (property = {}) => {
  if (Array.isArray(property.type)) {
    return property.type.find((type) => type !== "null");
  }
  if (property.anyOf) {
    return property.anyOf.find((entry) => entry.type !== "null")?.type;
  }
  return property.type;
};

const specialChoice = (value) => {
  if (Number(value) === 0) return "skip";
  if (Number(value) === -1) return "unlimited";
  return "count";
};

const clampNumber = (value, minimum, maximum) =>
  Math.min(
    maximum ?? Number.MAX_SAFE_INTEGER,
    Math.max(minimum ?? Number.MIN_SAFE_INTEGER, Number(value) || 0)
  );

function NumberStepper({
  value,
  minimum,
  maximum,
  unit,
  disabled,
  onChange,
  ariaLabel,
}) {
  const update = (nextValue) =>
    onChange(clampNumber(nextValue, minimum, maximum));

  return (
    <Box>
      <Stack data-theme-surface="control"
        direction="row"
        alignItems="center"
        sx={{
          width: "100%",
          minHeight: 40,
          border: "1px solid",
          borderColor: "divider",
          bgcolor: "background.default",
        }}
      >
        <IconButton
          size="small"
          disabled={disabled || Number(value) <= (minimum ?? 0)}
          onClick={() => update(Number(value) - 1)}
          aria-label={`${ariaLabel} -`}
          sx={{ borderRadius: 0, width: 40, alignSelf: "stretch" }}
        >
          <RemoveIcon fontSize="small" />
        </IconButton>
        <Typography
          component="output"
          aria-label={ariaLabel}
          variant="body1"
          fontWeight={900}
          sx={{ flex: 1, textAlign: "center" }}
        >
          {value}
        </Typography>
        <IconButton
          size="small"
          disabled={
            disabled || (maximum !== undefined && Number(value) >= maximum)
          }
          onClick={() => update(Number(value) + 1)}
          aria-label={`${ariaLabel} +`}
          sx={{ borderRadius: 0, width: 40, alignSelf: "stretch" }}
        >
          <AddIcon fontSize="small" />
        </IconButton>
        {unit && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              display: "grid",
              placeItems: "center",
              alignSelf: "stretch",
              minWidth: 88,
              px: 1.25,
              borderLeft: "1px solid",
              borderColor: "divider",
            }}
          >
            {unit}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}

export const validateProfiledConfig = (schema, data, profile, t) => {
  if (!schema || !data || !profile) return [];

  const required = new Set(schema.required || []);
  const sectionByField = new Map(
    profile.sections.flatMap((section) =>
      section.fields.map((fieldName) => [fieldName, section.id])
    )
  );

  return Object.entries(schema.properties || {}).flatMap(([name, property]) => {
    const value = data[name];
    const metadata = profile.fields[name];
    const label = metadata?.labelKey ? t(metadata.labelKey) : name;
    const sectionId = sectionByField.get(name);
    const errors = [];

    if (
      required.has(name) &&
      (value === undefined || value === null || value === "")
    ) {
      errors.push({
        id: `${name}-required`,
        label,
        message: t("settings.configForms.workbench.validation.required"),
        sectionId,
      });
      return errors;
    }

    if (value === undefined || value === null || value === "") return errors;

    const type = normalizeType(property);
    if (type === "integer" && !Number.isInteger(Number(value))) {
      errors.push({
        id: `${name}-integer`,
        label,
        message: t("settings.configForms.workbench.validation.integer"),
        sectionId,
      });
      return errors;
    }

    if (type === "integer" && property.minimum !== undefined) {
      if (Number(value) < property.minimum) {
        errors.push({
          id: `${name}-minimum`,
          label,
          message: t("settings.configForms.workbench.validation.minimum", {
            value: property.minimum,
          }),
          sectionId,
        });
      }
    }

    if (type === "integer" && property.maximum !== undefined) {
      if (Number(value) > property.maximum) {
        errors.push({
          id: `${name}-maximum`,
          label,
          message: t("settings.configForms.workbench.validation.maximum", {
            value: property.maximum,
          }),
          sectionId,
        });
      }
    }

    if (metadata?.kind === "url" && typeof value === "string") {
      try {
        const parsed = new URL(value);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
      } catch {
        errors.push({
          id: `${name}-url`,
          label,
          message: t("settings.configForms.workbench.validation.url"),
          sectionId,
        });
      }
    }

    if (type === "array" && Array.isArray(value)) {
      const allowedValues =
        property.items?.enum instanceof Array
          ? new Set(property.items.enum)
          : null;
      if (allowedValues && value.some((item) => !allowedValues.has(item))) {
        errors.push({
          id: `${name}-enum`,
          label,
          message: t("settings.configForms.workbench.validation.enum"),
          sectionId,
        });
      }
      if (new Set(value).size !== value.length) {
        errors.push({
          id: `${name}-duplicate`,
          label,
          message: t("settings.configForms.workbench.validation.duplicate"),
          sectionId,
        });
      }
      if (
        name === "regular_expressions" &&
        value.some(
          (expression) => typeof expression !== "string" || !expression.trim()
        )
      ) {
        errors.push({
          id: `${name}-empty-regex`,
          label,
          message: t("settings.configForms.workbench.validation.emptyRegex"),
          sectionId,
        });
      }
    }

    if (metadata?.placeholders && typeof value === "string") {
      const allowed = new Set(metadata.placeholders);
      const used = value.match(/\{[^{}]+\}/g) || [];
      const invalid = [...new Set(used.filter((token) => !allowed.has(token)))];
      if (invalid.length) {
        errors.push({
          id: `${name}-placeholder`,
          label,
          message: t("settings.configForms.workbench.validation.placeholder", {
            values: invalid.join(", "),
          }),
          sectionId,
        });
      }
    }

    return errors;
  });
};

function ToggleField({ name, value, metadata, disabled, onChange }) {
  const { t } = useTranslation();
  return (
    <Box data-theme-surface="panel"
      sx={{
        p: 1.5,
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.default",
      }}
    >
      <FormControlLabel
        control={
          <Switch
            name={name}
            checked={Boolean(value)}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
          />
        }
        label={
          <Box>
            <Typography variant="body2" fontWeight={800}>
              {t(metadata.labelKey)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {t(metadata.helpKey)}
            </Typography>
          </Box>
        }
        sx={{ m: 0, alignItems: "flex-start", gap: 0.75 }}
      />
    </Box>
  );
}

function CountChoiceField({
  name,
  value,
  metadata,
  property,
  disabled,
  onChange,
}) {
  const { t } = useTranslation();
  const choice = specialChoice(value);
  const unit = metadata.unitKey ? t(metadata.unitKey) : undefined;

  return (
    <Stack spacing={1.25}>
      <Box>
        <Typography variant="body2" fontWeight={800}>
          {t(metadata.labelKey)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {t(metadata.helpKey)}
        </Typography>
      </Box>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={choice}
        disabled={disabled}
        onChange={(_, nextChoice) => {
          if (!nextChoice) return;
          if (nextChoice === "skip") onChange(0);
          if (nextChoice === "unlimited") onChange(-1);
          if (nextChoice === "count") onChange(Number(value) > 0 ? value : 1);
        }}
        aria-label={t(metadata.labelKey)}
      >
        <ToggleButton value="skip">
          {t("settings.configForms.workbench.choices.skip")}
        </ToggleButton>
        <ToggleButton value="count">
          {t("settings.configForms.workbench.choices.count")}
        </ToggleButton>
        <ToggleButton value="unlimited">
          {t("settings.configForms.workbench.choices.unlimited")}
        </ToggleButton>
      </ToggleButtonGroup>
      {choice === "count" && (
        <StableNumberField
          name={name}
          size="small"
          disabled={disabled}
          value={value}
          onChange={onChange}
          inputProps={{
            min: Math.max(1, property.minimum || 1),
            max: property.maximum,
          }}
          InputProps={{
            endAdornment: unit ? (
              <InputAdornment position="end">{unit}</InputAdornment>
            ) : undefined,
          }}
        />
      )}
    </Stack>
  );
}

function MessageField({ name, value, metadata, disabled, onChange, data }) {
  const { t } = useTranslation();
  const placeholders = metadata.placeholders || [];
  const localizedPlaceholder = (placeholder) =>
    `{${t(
      `settings.configForms.workbench.placeholders.${placeholder.replace(
        /[{}]/g,
        ""
      )}`,
      { defaultValue: placeholder.replace(/[{}]/g, "") }
    )}}`;
  const displayValue = placeholders.reduce(
    (message, placeholder) =>
      message.replaceAll(placeholder, localizedPlaceholder(placeholder)),
    value || ""
  );
  const toStoredValue = (message) =>
    placeholders.reduce(
      (storedMessage, placeholder) =>
        storedMessage.replaceAll(
          localizedPlaceholder(placeholder),
          placeholder
        ),
      message
    );
  const nextCheckSeconds =
    name === "punish_message"
      ? data?.punish_interval_seconds
      : data?.warning_interval_seconds;
  const warningTotal =
    Number(data?.number_of_warnings) === -1
      ? "∞"
      : data?.number_of_warnings ?? 2;

  const insertPlaceholder = (placeholder) => {
    const current = value || "";
    const separator = current && !current.endsWith(" ") ? " " : "";
    onChange(`${current}${separator}${placeholder}`);
  };

  const preview = (value || "")
    .replaceAll("{player_name}", "Bumse")
    .replaceAll("{squad_name}", "Able")
    .replaceAll("{max_warnings}", String(data?.number_of_warnings ?? 2))
    .replaceAll("{received_warnings}", "1")
    .replaceAll("{max_punishes}", String(data?.number_of_punishments ?? 2))
    .replaceAll("{received_punishes}", "1")
    .replaceAll("{next_check_seconds}", String(nextCheckSeconds ?? 60))
    .replaceAll(
      "{kick_grace_period}",
      String(data?.kick_grace_period_seconds ?? 60)
    );

  return (
    <Stack spacing={1.25}>
      <Box>
        <Typography
          variant="overline"
          fontWeight={800}
          sx={{ display: "block", lineHeight: 1.25 }}
        >
          {t(metadata.labelKey)}
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", lineHeight: 1.35, mt: 0.4 }}
        >
          {t(metadata.helpKey)}
        </Typography>
      </Box>
      <TextField
        name={name}
        inputProps={{ "aria-label": t(metadata.labelKey) }}
        value={displayValue}
        disabled={disabled}
        onChange={(event) => onChange(toStoredValue(event.target.value))}
        multiline
        minRows={name === "warning_message" ? 2 : 3}
        fullWidth
        sx={
          name === "warning_message"
            ? {
                mt: "4px !important",
                "& .MuiInputBase-root": { minHeight: 82 },
              }
            : undefined
        }
      />
      <Typography variant="caption" color="text.secondary">
        {t("settings.configForms.workbench.availablePlaceholders")}
      </Typography>
      <Stack
        direction="row"
        spacing={0.75}
        useFlexGap
        flexWrap="wrap"
        sx={{ mt: "2px !important" }}
      >
        {placeholders.map((placeholder) => (
          <Chip
            key={placeholder}
            label={t(
              `settings.configForms.workbench.placeholders.${placeholder.replace(
                /[{}]/g,
                ""
              )}`,
              { defaultValue: placeholder }
            )}
            size="small"
            variant="outlined"
            disabled={disabled}
            onClick={() => insertPlaceholder(placeholder)}
            sx={{ height: 24, "& .MuiChip-label": { px: 1 } }}
          />
        ))}
      </Stack>
      <Box sx={{ pt: 1 }}>
        <Typography
          variant="overline"
          color="text.primary"
          sx={{ display: "block", lineHeight: 1.25, mb: 0.75 }}
        >
          {t("settings.configForms.workbench.messagePreview")}
        </Typography>
        <Box data-theme-surface="panel"
          sx={{
            p: 1.5,
            minHeight: name === "warning_message" ? 93 : undefined,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            border: "1px solid",
            borderColor: "divider",
            bgcolor: "action.hover",
            borderRadius: 0,
          }}
        >
          <Typography
            variant="body2"
            sx={{ overflowWrap: "anywhere", whiteSpace: "pre-line" }}
          >
            {preview || t("settings.configForms.workbench.messagePreviewEmpty")}
          </Typography>
          {name === "warning_message" && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mt: 0.75 }}
            >
              {t("settings.configForms.workbench.warningPreviewMeta", {
                current: 1,
                total: warningTotal,
                seconds: data?.warning_interval_seconds ?? 60,
              })}
            </Typography>
          )}
        </Box>
      </Box>
    </Stack>
  );
}

function FieldControl({
  name,
  value,
  metadata,
  property,
  disabled,
  onChange,
  data,
}) {
  const { t, i18n } = useTranslation();
  const phone = useAuroraPhone();
  const type = normalizeType(property);

  if (metadata.kind === "toggle" || type === "boolean") {
    return (
      <ToggleField
        name={name}
        value={value}
        metadata={metadata}
        disabled={disabled}
        onChange={onChange}
        data={data}
      />
    );
  }

  if (
    metadata.kind === "number" &&
    Object.prototype.hasOwnProperty.call(metadata.specialValues || {}, "-1")
  ) {
    return (
      <CountChoiceField
        name={name}
        value={value}
        metadata={metadata}
        property={property}
        disabled={disabled}
        onChange={onChange}
      />
    );
  }

  if (metadata.kind === "textarea") {
    return (
      <MessageField
        name={name}
        value={value}
        metadata={metadata}
        disabled={disabled}
        onChange={onChange}
        data={data}
      />
    );
  }

  if (phone && ["roles", "tags"].includes(metadata.kind)) {
    const free = metadata.kind === "tags";
    return (
      <Stack gap={0.75}>
        <MobileSectionPicker
          field multiple searchable allowCreate={free} disabled={disabled}
          options={free ? [] : getAllRoles().map(({value, label}) => ({
            value, label: t(`settings.configForms.roles.${value}`, { defaultValue: label })
          }))}
          label={t(metadata.labelKey)}
          value={value || []} onSelect={onChange}
        />
        <Typography color="text.secondary" variant="body2">{t(metadata.helpKey)}</Typography>
      </Stack>
    );
  }
  if (metadata.kind === "roles") {
    const roleOptions = getAllRoles().map((role) => ({
      ...role,
      label: t(`settings.configForms.roles.${role.value}`, {
        defaultValue: role.label,
      }),
    }));
    const selected = (value || []).map(
      (roleValue) =>
        roleOptions.find((option) => option.value === roleValue) || {
          value: roleValue,
          label: roleValue,
        }
    );

    return (
      <Autocomplete
        multiple
        options={roleOptions}
        value={selected}
        disabled={disabled}
        isOptionEqualToValue={(option, selectedOption) =>
          option.value === selectedOption.value
        }
        onChange={(_, nextValue) =>
          onChange(nextValue.map((item) => item.value))
        }
        renderInput={(params) => (
          <TextField
            {...params}
            label={t(metadata.labelKey)}
            helperText={t(metadata.helpKey)}
          />
        )}
      />
    );
  }

  if (metadata.kind === "tags") {
    return (
      <Autocomplete
        multiple
        freeSolo
        options={[]}
        value={value || []}
        disabled={disabled}
        onChange={(_, nextValue) => onChange(nextValue)}
        renderInput={(params) => (
          <TextField
            {...params}
            label={t(metadata.labelKey)}
            helperText={t(metadata.helpKey)}
          />
        )}
      />
    );
  }

  const unit = metadata.unitKey ? t(metadata.unitKey) : undefined;
  const specialValue = metadata.specialValues?.[value];
  const help = t(metadata.helpKey);
  const hint = specialValue && t(`settings.configForms.specialValues.${specialValue}`);
  const helper =
    hint && !help.toLowerCase().includes(hint.toLowerCase())
      ? `${help} ${hint}`
      : help;

  if (type === "integer") {
    return (
      <StableNumberField
        name={name}
        label={t(metadata.labelKey)}
        helperText={helper}
        value={value}
        disabled={disabled}
        onChange={onChange}
        fullWidth
        inputProps={{
          min: property.minimum,
          max: property.maximum,
          lang: i18n.language,
        }}
        InputProps={{
          endAdornment: unit ? (
            <InputAdornment position="end">{unit}</InputAdornment>
          ) : undefined,
        }}
      />
    );
  }

  return (
    <TextField
      name={name}
      type={metadata.kind === "url" ? "url" : "text"}
      label={t(metadata.labelKey)}
      helperText={helper}
      placeholder={
        metadata.placeholderKey ? t(metadata.placeholderKey) : undefined
      }
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) =>
        onChange(
          metadata.kind === "url" && event.target.value === ""
            ? null
            : event.target.value
        )
      }
      fullWidth
      InputProps={{
        endAdornment: unit ? (
          <InputAdornment position="end">{unit}</InputAdornment>
        ) : undefined,
      }}
    />
  );
}

function WarningFields({ profile, schema, data, disabled, onChange }) {
  const { t } = useTranslation();
  const countMetadata = profile.fields.number_of_warnings;
  const countProperty = schema.properties?.number_of_warnings || {};
  const countChoice = specialChoice(data.number_of_warnings);

  return (
    <Stack spacing={2.5}>
      <Stack spacing={0}>
        <Typography
          variant="overline"
          fontWeight={800}
          sx={{ display: "block" }}
        >
          {t("settings.configForms.workbench.warningMode")}
        </Typography>
        <ToggleButtonGroup
          exclusive
          fullWidth
          size="small"
          value={countChoice}
          disabled={disabled}
          onChange={(_, nextChoice) => {
            if (!nextChoice) return;
            if (nextChoice === "skip") onChange("number_of_warnings", 0);
            if (nextChoice === "unlimited") onChange("number_of_warnings", -1);
            if (nextChoice === "count") {
              onChange(
                "number_of_warnings",
                Number(data.number_of_warnings) > 0
                  ? data.number_of_warnings
                  : 1
              );
            }
          }}
          aria-label={t(countMetadata.labelKey)}
          sx={{
            borderRadius: 0,
            overflow: "hidden",
            "& .MuiToggleButton-root": {
              borderRadius: 0,
              py: 0.9,
              textTransform: "none",
            },
            "& .Mui-selected": {
              bgcolor: "rgba(214, 170, 77, 0.08) !important",
              color: "primary.main !important",
              borderColor: "primary.main !important",
              borderRadius: "0 !important",
            },
          }}
        >
          {["skip", "count", "unlimited"].map((choice) => (
            <ToggleButton key={choice} value={choice}>
              <Box>
                <Typography variant="body2" fontWeight={850}>
                  {t(`settings.configForms.workbench.choices.${choice}`)}
                </Typography>
                <Typography
                  component="span"
                  variant="caption"
                  color="text.secondary"
                >
                  {t(`settings.configForms.workbench.choiceHelp.${choice}`)}
                </Typography>
              </Box>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            sm: "minmax(0, 323px) minmax(0, 280px)",
          },
          gap: { xs: 2, sm: 3.25 },
          maxWidth: { sm: 629 },
        }}
      >
        {countChoice === "count" && (
          <Box>
            <Typography variant="overline" fontWeight={800} sx={{ mb: 0.75 }}>
              {t("settings.configForms.workbench.warningsBeforePunish")}
            </Typography>
            <NumberStepper
              value={data.number_of_warnings}
              minimum={Math.max(1, countProperty.minimum || 1)}
              maximum={countProperty.maximum}
              disabled={disabled}
              onChange={(value) => onChange("number_of_warnings", value)}
              ariaLabel={t(countMetadata.labelKey)}
            />
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", mt: 0.75 }}
            >
              {t("settings.configForms.workbench.warningsBeforePunishHelp")}
            </Typography>
          </Box>
        )}
        <Box>
          <Typography variant="overline" fontWeight={800} sx={{ mb: 0.75 }}>
            {t(profile.fields.warning_interval_seconds.labelKey)}
          </Typography>
          <NumberStepper
            value={data.warning_interval_seconds}
            minimum={schema.properties?.warning_interval_seconds?.minimum ?? 1}
            maximum={schema.properties?.warning_interval_seconds?.maximum}
            unit={t(profile.fields.warning_interval_seconds.unitKey)}
            disabled={disabled}
            onChange={(value) => onChange("warning_interval_seconds", value)}
            ariaLabel={t(profile.fields.warning_interval_seconds.labelKey)}
          />
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: "block", mt: 0.75 }}
          >
            {t("settings.configForms.workbench.warningIntervalHelp")}
          </Typography>
        </Box>
      </Box>

      <MessageField
        name="warning_message"
        value={data.warning_message}
        metadata={profile.fields.warning_message}
        disabled={disabled}
        onChange={(value) => onChange("warning_message", value)}
        data={data}
      />
    </Stack>
  );
}

export function NoLeaderOperationModeControl({
  data,
  disabled = false,
  onChange,
  translationRoot = "settings.configForms.noLeader",
  supportsDryRun = true,
}) {
  const { t } = useTranslation();
  return (
    <ConfigOperationModeControl
      data={data}
      disabled={disabled}
      onChange={onChange}
      supportsDryRun={supportsDryRun}
      ariaLabel={t(`${translationRoot}.workbench.mode.title`)}
      labels={{
        off: t(`${translationRoot}.workbench.mode.off`),
        observe: t(`${translationRoot}.workbench.mode.observe`),
        active: t(`${translationRoot}.workbench.mode.active`),
      }}
    />
  );
}

function StageCard({ number, title, description, status, disabled, children }) {
  return (
    <Box data-theme-surface="panel"
      sx={{
        ...cardSx,
        p: { xs: 1.5, md: 2 },
        opacity: disabled ? 0.58 : 1,
        transition: "opacity 140ms ease",
      }}
    >
      <Stack direction="row" spacing={1.25} alignItems="flex-start">
        <Box data-theme-surface="control"
          aria-hidden="true"
          sx={{
            display: "grid",
            placeItems: "center",
            width: 30,
            height: 30,
            flex: "0 0 auto",
            border: "1px solid",
            borderColor: disabled ? "divider" : "primary.main",
            color: disabled ? "text.disabled" : "primary.main",
            fontWeight: 900,
          }}
        >
          {number}
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            useFlexGap
            flexWrap="wrap"
          >
            <Typography variant="subtitle1" fontWeight={850}>
              {title}
            </Typography>
            <Chip label={status} size="small" variant="outlined" />
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {description}
          </Typography>
        </Box>
      </Stack>
      <Divider sx={{ my: 1.75 }} />
      {children}
    </Box>
  );
}

function FieldRenderer({ name, profile, schema, data, disabled, onChange }) {
  const metadata = profile.fields[name];
  if (!metadata) return null;
  return (
    <FieldControl
      name={name}
      value={data[name]}
      metadata={metadata}
      property={schema.properties?.[name] || {}}
      disabled={disabled}
      onChange={(value) => onChange(name, value)}
      data={data}
    />
  );
}

function OperationSection({
  profile,
  schema,
  data,
  disabled,
  onChange,
  translationRoot,
}) {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  return (
    <Stack spacing={2}>
      <Box
        data-theme-surface={phone ? undefined : "panel"}
        sx={phone ? {} : { ...cardSx, p: { xs: 1.5, md: 2 } }}
      >
        <Box sx={{ maxWidth: 620 }}>
          <FieldRenderer
            name="dont_do_anything_below_this_number_of_players"
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
          />
        </Box>
      </Box>
      <PhoneTask button title={t("common.information")}>
        <Alert severity="info" icon={<InfoOutlinedIcon />}>
          {t(`${translationRoot}.workbench.operation.help`)}
        </Alert>
      </PhoneTask>
    </Stack>
  );
}

function DetectionSection({
  profile,
  schema,
  data,
  disabled,
  onChange,
  translationRoot,
}) {
  const { t } = useTranslation();
  const checks = Math.max(0, Number(data.number_of_notes) || 0);
  const interval = Math.max(0, Number(data.notes_interval_seconds) || 0);
  return (
    <Stack spacing={2}>
      <Box data-theme-surface="panel" sx={{ ...cardSx, p: { xs: 1.5, md: 2 } }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" },
            gap: 2,
          }}
        >
          {["number_of_notes", "notes_interval_seconds"].map((name) => (
            <FieldRenderer
              key={name}
              name={name}
              profile={profile}
              schema={schema}
              data={data}
              disabled={disabled}
              onChange={onChange}
            />
          ))}
        </Box>
      </Box>
      <Box data-theme-surface="panel"
        sx={{
          ...cardSx,
          display: "grid",
          gridTemplateColumns: "auto minmax(0, 1fr)",
          gap: 1.25,
          alignItems: "center",
          p: 1.5,
        }}
      >
        <CheckCircleOutlineIcon color="primary" />
        <Box>
          <Typography variant="body2" fontWeight={800}>
            {checks === 0
              ? t(`${translationRoot}.workbench.detection.skipped`)
              : t(`${translationRoot}.workbench.detection.result`, {
                  count: checks,
                  checks,
                  seconds: checks * interval,
                })}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {t(`${translationRoot}.workbench.detection.help`)}
          </Typography>
        </Box>
      </Box>
    </Stack>
  );
}

function ExemptionsSection({ profile, schema, data, disabled, onChange }) {
  const hasRoleExemptions = Boolean(profile.fields.immune_roles);
  const hasFlagExemptions = Boolean(profile.fields.whitelist_flags);
  const hasLevelExemption = Boolean(profile.fields.immune_player_level);
  return (
    <Stack spacing={2}>
      {hasRoleExemptions && (
        <Box data-theme-surface="panel" sx={{ ...cardSx, p: { xs: 1.5, md: 2 } }}>
          <FieldRenderer
            name="immune_roles"
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
          />
        </Box>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1.35fr 0.65fr" },
          gap: 2,
        }}
      >
        {hasFlagExemptions && (
          <Box data-theme-surface="panel" sx={{ ...cardSx, p: { xs: 1.5, md: 2 } }}>
            <PlayerFlagPicker
              value={data.whitelist_flags || []}
              disabled={disabled}
              onChange={(value) => onChange("whitelist_flags", value)}
            />
          </Box>
        )}
        {hasLevelExemption && (
          <Box data-theme-surface="panel" sx={{ ...cardSx, p: { xs: 1.5, md: 2 } }}>
            <FieldRenderer
              name="immune_player_level"
              profile={profile}
              schema={schema}
              data={data}
              disabled={disabled}
              onChange={onChange}
            />
          </Box>
        )}
      </Box>
    </Stack>
  );
}

function ActionsSection({
  profile,
  schema,
  data,
  disabled,
  onChange,
  translationRoot,
}) {
  const { t } = useTranslation();
  const warningsDisabled = Number(data.number_of_warnings) === 0;
  const punishmentsDisabled = Number(data.number_of_punishments) === 0;
  const kickDisabled = !data.kick_after_max_punish;
  const kickUnreachable =
    !kickDisabled &&
    (Number(data.number_of_warnings) === -1 ||
      Number(data.number_of_punishments) === -1 ||
      Number(data.number_of_punishments) <= 0);
  const status = (isDisabled, count) =>
    isDisabled
      ? t(`${translationRoot}.workbench.actions.inactive`)
      : Number(count) === -1
      ? t(`${translationRoot}.workbench.actions.unlimited`)
      : t(`${translationRoot}.workbench.actions.configured`);

  return (
    <Stack spacing={1.5}>
      <StageCard
        number={1}
        title={t(`${translationRoot}.sections.warnings.title`)}
        description={t(`${translationRoot}.sections.warnings.description`)}
        status={status(warningsDisabled, data.number_of_warnings)}
        disabled={warningsDisabled}
      >
        <WarningFields
          profile={profile}
          schema={schema}
          data={data}
          disabled={disabled}
          onChange={onChange}
        />
      </StageCard>

      <StageCard
        number={2}
        title={t(`${translationRoot}.sections.punishments.title`)}
        description={t(`${translationRoot}.sections.punishments.description`)}
        status={status(punishmentsDisabled, data.number_of_punishments)}
        disabled={punishmentsDisabled}
      >
        <Stack spacing={2}>
          <FieldRenderer
            name="number_of_punishments"
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
          />
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                md: "repeat(3, minmax(0, 1fr))",
              },
              gap: 2,
            }}
          >
            {[
              "min_squad_players_for_punish",
              "min_server_players_for_punish",
              "punish_interval_seconds",
            ]
              .filter((name) => profile.fields[name])
              .map((name) => (
                <FieldRenderer
                  key={name}
                  name={name}
                  profile={profile}
                  schema={schema}
                  data={data}
                  disabled={disabled}
                  onChange={onChange}
                />
              ))}
          </Box>
          <FieldRenderer
            name="punish_message"
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
          />
        </Stack>
      </StageCard>

      <StageCard
        number={3}
        title={t(`${translationRoot}.sections.kick.title`)}
        description={t(`${translationRoot}.sections.kick.description`)}
        status={
          kickUnreachable
            ? t(`${translationRoot}.workbench.actions.unreachable`)
            : status(kickDisabled)
        }
        disabled={kickDisabled}
      >
        <Stack spacing={2}>
          <FieldRenderer
            name="kick_after_max_punish"
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
          />
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "1fr",
                md: "repeat(3, minmax(0, 1fr))",
              },
              gap: 2,
            }}
          >
            {[
              "min_squad_players_for_kick",
              "min_server_players_for_kick",
              "kick_grace_period_seconds",
            ]
              .filter((name) => profile.fields[name])
              .map((name) => (
                <FieldRenderer
                  key={name}
                  name={name}
                  profile={profile}
                  schema={schema}
                  data={data}
                  disabled={disabled || kickDisabled}
                  onChange={onChange}
                />
              ))}
          </Box>
          <FieldRenderer
            name="kick_message"
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled || kickDisabled}
            onChange={onChange}
          />
        </Stack>
      </StageCard>
    </Stack>
  );
}

function NotificationsSection({
  profile,
  schema,
  data,
  disabled,
  onChange,
  translationRoot,
}) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Box data-theme-surface="panel" sx={{ ...cardSx, p: { xs: 1.5, md: 2 } }}>
        <FieldRenderer
          name="discord_webhook_url"
          profile={profile}
          schema={schema}
          data={data}
          disabled={disabled}
          onChange={onChange}
        />
      </Box>
      <Alert severity="info" icon={<InfoOutlinedIcon />}>
        {t(`${translationRoot}.workbench.notifications.help`)}
      </Alert>
    </Stack>
  );
}

export default function GuidedConfigForm({
  profile,
  schema,
  data,
  activeSection,
  disabled = false,
  onChange,
}) {
  const { t } = useTranslation();
  const translationRoot =
    profile.translationRoot || "settings.configForms.noLeader";
  const compactOperation = useAuroraPhone() && activeSection === "operation";
  return (
    <Stack spacing={2} data-testid="config-guided-form">
      {!data.enabled && (
        <Alert severity="info" icon={<InfoOutlinedIcon />}>
          {t("settings.configForms.workbench.ruleDisabledNotice")}
        </Alert>
      )}
      <Box data-section={activeSection}>
        <SectionHeader
          section={activeSection}
          translationRoot={translationRoot}
        />
        {!compactOperation && <Divider sx={{ my: 2 }} />}
        {activeSection === "operation" && (
          <OperationSection
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
            translationRoot={translationRoot}
          />
        )}
        {activeSection === "detection" && (
          <DetectionSection
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
            translationRoot={translationRoot}
          />
        )}
        {activeSection === "exemptions" && (
          <ExemptionsSection
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
            translationRoot={translationRoot}
          />
        )}
        {activeSection === "actions" && (
          <ActionsSection
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
            translationRoot={translationRoot}
          />
        )}
        {activeSection === "notifications" && (
          <NotificationsSection
            profile={profile}
            schema={schema}
            data={data}
            disabled={disabled}
            onChange={onChange}
            translationRoot={translationRoot}
          />
        )}
      </Box>
    </Stack>
  );
}
