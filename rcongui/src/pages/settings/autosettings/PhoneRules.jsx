import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  ScienceOutlined,
  GroupsOutlined,
  ArrowDownwardRounded,
} from "@mui/icons-material";
import { useTranslation } from "react-i18next";
import { phonePanel } from "@/components/shared/PhoneControls";
import { cmd } from "@/utils/fetchUtils";

function Rule({ rule, number }) {
  const { t } = useTranslation();
  const conditions = Object.entries(rule?.conditions ?? {});
  const actions = Object.keys(rule?.commands ?? {});
  const labels = {
    set_votemap_whitelist: t("mobileLive.rulePool"),
    set_idle_autokick_time: t("mobileLive.ruleIdle"),
    set_autobalance_threshold: t("mobileLive.ruleBalance"),
    set_welcome_message: t("mobileLive.ruleWelcome"),
    set_team_switch_cooldown: t("mobileLive.ruleCooldown"),
  };
  return (
    <Stack gap={1} sx={{ ...phonePanel, p: 1.75 }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
      >
        <Typography color="text.secondary">
          {t("mobileLive.ruleWhen")}
        </Typography>
        <Typography
          color="primary.main"
          sx={{ fontSize: 14, overflowWrap: "anywhere" }}
        >
          {typeof rule?.name === "string" ? rule.name : "#" + number}
        </Typography>
      </Stack>
      {!conditions.length && t("mobileLive.ruleAlways")}
      {conditions.map(([key, params]) =>
        key === "player_count" ? (
          <Stack key={key} direction="row" alignItems="center" gap={1}>
            <GroupsOutlined color="primary" />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 18, fontWeight: 700 }}>
                {t("mobileLive.rulePlayers")} · {String(params?.min ?? 0)} –{" "}
                {String(params?.max ?? 100)}
              </Typography>
              {params?.not && (
                <Typography color="text.secondary">
                  {t("mobileLive.ruleWithout")}
                </Typography>
              )}
            </Box>
          </Stack>
        ) : (
          <Box key={key} sx={{ overflowWrap: "anywhere" }}>
            {key}
          </Box>
        )
      )}
      <Stack
        direction="row"
        alignItems="center"
        gap={1}
        sx={{
          pt: 1.5,
          borderTop: "1px solid",
          borderColor: "divider",
          color: "text.secondary",
        }}
      >
        <ArrowDownwardRounded color="primary" fontSize="small" />
        {t("mobileLive.ruleThen")} · {actions.length}
      </Stack>
      {actions.map((key) => (
        <Box key={key} sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
          {Object.hasOwn(labels, key) ? labels[key] : key.replace(/^set_/, "").replaceAll("_", " ")}
        </Box>
      ))}
    </Stack>
  );
}

// Only use the simulation endpoint. Applying a draft remains a separate action.
export default function PhoneRules({ draft }) {
  const { t } = useTranslation();
  const [players, setPlayers] = useState("40");
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState(null);
  let rules;
  try {
    rules = JSON.parse(draft)?.rules;
  } catch {
    /* The JSON editor stays available while typing. */
  }
  const valid = Array.isArray(rules);
  const result =
    preview?.draft === draft && preview.players === players
      ? preview.result
      : null;
  const check = async () => {
    setPending(true);
    try {
      const response = await cmd.PREVIEW_AUTOSETTINGS({
        payload: {
          settings: draft,
          scenario: { player_count: Number(players) },
        },
        throwRouteError: false,
      });
      setPreview({
        draft,
        players,
        result: response?.result || { failed: true },
      });
    } catch {
      setPreview({ draft, players, result: { failed: true } });
    } finally {
      setPending(false);
    }
  };
  return (
    <Stack gap={1.5} sx={{ py: 1.25, minWidth: 0 }}>
      {!valid ? (
        <Alert severity="warning">{t("mobileLive.ruleInvalid")}</Alert>
      ) : rules.length === 0 ? (
        <Typography sx={{ p: 1.5 }}>{t("mobileLive.ruleNone")}</Typography>
      ) : (
        rules.map((rule, index) => (
          <Rule key={index} rule={rule} number={index + 1} />
        ))
      )}
      <Stack
        direction="row"
        gap={1}
        alignItems="flex-end"
        sx={{ px: 1, "& .MuiButton-root": { minHeight: 50 } }}
      >
        <TextField
          size="small"
          value={players}
          onChange={(event) => setPlayers(event.target.value)}
          type="number"
          label={t("mobileLive.rulePlayers")}
          inputProps={{ min: 0, max: 100, step: 1, inputMode: "numeric" }}
          sx={{ flex: "0 1 124px", minWidth: 0 }}
        />
        <Button
          type="button"
          variant="outlined"
          disabled={
            pending ||
            !valid ||
            !/^\d{1,3}$/.test(players) ||
            Number(players) > 100
          }
          startIcon={<ScienceOutlined />}
          onClick={check}
          sx={{ flex: 1, minHeight: 48 }}
        >
          {t(pending ? "common.loading" : "mobileLive.ruleCheck")}
        </Button>
      </Stack>
      {result && (
        <Alert
          severity={
            result.failed || !result.valid
              ? "error"
              : !result.simulation_complete || result.warnings?.length
              ? "warning"
              : "info"
          }
        >
          {result.failed
            ? t("mobileLive.ruleUnavailable")
            : !result.valid
            ? t("mobileLive.ruleInvalid")
            : !result.simulation_complete
            ? t("mobileLive.ruleIncomplete")
            : t("mobileLive.ruleMatch") +
              " · " +
              (result.matched_rule_indexes
                ?.map((i) => "#" + (i + 1))
                .join(", ") || "0")}
          {[...(result.errors ?? []), ...(result.warnings ?? [])].map(
            (issue, i) => (
              <Box key={i} sx={{ overflowWrap: "anywhere" }}>
                {issue.path} · {issue.code}
              </Box>
            )
          )}
        </Alert>
      )}
    </Stack>
  );
}
