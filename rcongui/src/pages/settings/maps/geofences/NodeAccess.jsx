import { Checkbox, FormControlLabel, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { nodeRoles } from "./presets.mjs";

export default function NodeAccess({ zones, onChange }) {
  const { t } = useTranslation(undefined, { keyPrefix: "geofences" });
  return (
    <Stack
      gap={0.5}
      data-testid="node-access"
      role="group"
      aria-label={t("nodeAccess")}
    >
      <Typography variant="subtitle2">{t("nodeAccess")}</Typography>
      <Stack direction="row" gap={1.5} flexWrap="wrap" useFlexGap>
        {nodeRoles.map((role) => {
          const count = zones.filter((z) =>
            z.node_roles?.includes(role)
          ).length;
          const mixed = count > 0 && count < zones.length;
          return (
            <FormControlLabel
              key={role}
              sx={{ m: 0 }}
              label={
                t(role) +
                (zones.length > 1 ? ` (${count}/${zones.length})` : "")
              }
              control={
                <Checkbox
                  size="small"
                  checked={count === zones.length}
                  indeterminate={mixed}
                  inputProps={{ "aria-checked": mixed ? "mixed" : count > 0 }}
                  onChange={(e) => onChange(role, e.target.checked)}
                />
              }
            />
          );
        })}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {t("nodeHint")}
      </Typography>
      {zones.some((z) =>
        nodeRoles.some((r) => z.exempt_roles?.includes(r))
      ) && (
        <Typography variant="caption" color="warning.main">
          {t("nodeException")}
        </Typography>
      )}
    </Stack>
  );
}
