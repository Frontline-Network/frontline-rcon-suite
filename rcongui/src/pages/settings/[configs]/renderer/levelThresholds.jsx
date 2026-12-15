import MobileSectionPicker from "@/components/shared/MobileSectionPicker";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { withJsonFormsControlProps } from "@jsonforms/react";
import {
  Box,
  Button,
  FormControl,
  FormHelperText,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { rankWith, scopeEndsWith } from "@jsonforms/core";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import { useState } from "react";
import { getAllRoles, getRoleLabel } from "@/constants/roles";
import { useTranslation } from "react-i18next";

const LevelThresholdsRenderer = (props) => {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  const { data, handleChange, path, label, description, errors } = props;
  const [selectedRole, setSelectedRole] = useState("");
  const hasErrors = Boolean(errors?.length);

  const thresholds = data || {};
  const configuredRoles = Object.keys(thresholds);
  const roleTitle = (key) =>
    phone
      ? t(`settings.configForms.roles.${key}`, {
          defaultValue: getRoleLabel(key),
        })
      : getRoleLabel(key);
  const allRoles = getAllRoles().map(({ value }) => ({
    value,
    label: roleTitle(value),
  }));
  const availableRolesToAdd = allRoles.filter(
    (role) => !configuredRoles.includes(role.value)
  );

  const handleAddRole = () => {
    if (!selectedRole) return;

    const newThresholds = {
      ...thresholds,
      [selectedRole]: {
        label: getRoleLabel(selectedRole),
        min_players: 0,
        min_level: 0,
      },
    };

    handleChange(path, newThresholds);
    setSelectedRole("");
  };

  const handleRemoveRole = (roleKey) => {
    const newThresholds = { ...thresholds };
    delete newThresholds[roleKey];
    handleChange(path, newThresholds);
  };

  const handleUpdateRole = (roleKey, field, value) => {
    const newThresholds = {
      ...thresholds,
      [roleKey]: {
        ...thresholds[roleKey],
        [field]: field === "label" ? value : parseInt(value, 10) || 0,
      },
    };
    handleChange(path, newThresholds);
  };

  return (
    <FormControl
      data-phone-form={phone || undefined}
      fullWidth
      margin="normal"
      error={hasErrors}
    >
      <InputLabel
        shrink
        sx={{ position: "relative", transform: "none", mb: 1 }}
      >
        {label || "level_thresholds"}
      </InputLabel>
      {description && (
        <FormHelperText sx={{ mt: 0, mb: 1 }}>{description}</FormHelperText>
      )}

      <Box sx={{ mt: 1 }}>
        {configuredRoles.map((roleKey, index) => {
          const roleConfig = thresholds[roleKey];
          const roleLabel = roleTitle(roleKey);

          return (
            <Box key={roleKey} sx={{ mb: 2 }}>
              <Stack
                direction="row"
                spacing={1}
                alignItems="flex-start"
                sx={
                  phone
                    ? {
                        display: "grid",
                        gridTemplateColumns: "minmax(0,1fr) 44px",
                        alignItems: "center",
                        gap: 1,
                        mb: 2,
                        "& > *": { m: "0 !important" },
                      }
                    : { mb: 1 }
                }
              >
                <Typography variant="body2" sx={{ pt: 1, minWidth: 120 }}>
                  {roleLabel}
                </Typography>
                <Box
                  sx={
                    phone
                      ? { gridRow: 2, gridColumn: "1/-1", minWidth: 0 }
                      : { flex: 1 }
                  }
                >
                  <Stack spacing={1}>
                    <TextField
                      fullWidth
                      label={t("settings.config.label")}
                      value={roleConfig.label || ""}
                      onChange={(e) =>
                        handleUpdateRole(roleKey, "label", e.target.value)
                      }
                      size="small"
                    />
                    <Stack direction="row" spacing={1}>
                      <TextField
                        label={t("settings.config.minPlayers")}
                        type="number"
                        value={roleConfig.min_players ?? 0}
                        onChange={(e) =>
                          handleUpdateRole(
                            roleKey,
                            "min_players",
                            e.target.value
                          )
                        }
                        inputProps={{ inputMode: "numeric", min: 0, max: 100 }}
                        size="small"
                        sx={{ flex: 1 }}
                      />
                      <TextField
                        label={t("settings.config.minLevel")}
                        type="number"
                        value={roleConfig.min_level ?? 0}
                        onChange={(e) =>
                          handleUpdateRole(roleKey, "min_level", e.target.value)
                        }
                        inputProps={{ inputMode: "numeric", min: 0, max: 500 }}
                        size="small"
                        sx={{ flex: 1 }}
                      />
                    </Stack>
                  </Stack>
                </Box>
                <IconButton
                  size="small"
                  onClick={() => handleRemoveRole(roleKey)}
                  aria-label={t("settings.config.removeRole", {
                    role: roleLabel,
                  })}
                  sx={{ mt: 0.5 }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Stack>
            </Box>
          );
        })}

        {availableRolesToAdd.length > 0 && (
          <Stack
            direction={phone ? "column" : "row"}
            spacing={1}
            alignItems={phone ? "stretch" : "center"}
            sx={{ mt: 1 }}
          >
            {phone ? (
              <MobileSectionPicker
                label={t("settings.config.selectRole")}
                value={selectedRole}
                onSelect={setSelectedRole}
                options={availableRolesToAdd}
                searchable
              />
            ) : (
              <Select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                size="small"
                displayEmpty
                sx={{ minWidth: 200 }}
              >
                <MenuItem value="" disabled>
                  {t("settings.config.selectRole")}
                </MenuItem>
                {availableRolesToAdd.map((role) => (
                  <MenuItem key={role.value} value={role.value}>
                    {role.label}
                  </MenuItem>
                ))}
              </Select>
            )}
            <Button
              variant={phone ? "outlined" : "text"}
              startIcon={<AddIcon />}
              onClick={handleAddRole}
              disabled={!selectedRole}
              size="small"
            >
              {t("settings.config.addRole")}
            </Button>
          </Stack>
        )}
      </Box>

      {hasErrors && <FormHelperText error>{errors}</FormHelperText>}
    </FormControl>
  );
};

export const levelThresholdsTester = rankWith(
  10,
  scopeEndsWith("level_thresholds")
);

export const renderer = withJsonFormsControlProps(LevelThresholdsRenderer);
