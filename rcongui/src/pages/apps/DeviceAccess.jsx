import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  DesktopWindows as DesktopIcon,
  PhoneAndroid as PhoneIcon,
  QrCode2 as QrCodeIcon,
  Refresh,
  Launch,
} from "@mui/icons-material";
import { useMutation, useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { mobileRequest } from "@/utils/fetchUtils";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";

export function WindowsConnection({ code }) {
  const { t } = useTranslation();
  const [desktopCode, setDesktopCode] = useState(code);
  const [desktopPassword, setDesktopPassword] = useState("");
  const [mobileError, setMobileError] = useState("");
  const approveDesktopMutation = useMutation({
    mutationFn: () =>
      mobileRequest("desktop-authorizations/approve", {
        method: "POST",
        payload: {
          user_code: desktopCode.trim().toUpperCase(),
          password: desktopPassword,
          approve: true,
        },
      }),
    onSuccess: () => {
      setDesktopPassword("");
      setMobileError("");
    },
    onError: (error) => setMobileError(error.message),
  });

  return (
    <Stack gap={2} id="crcon-desktop" sx={{ maxWidth: 550 }}>
      {approveDesktopMutation.isSuccess ? (
        <>
          <Alert severity="success">
            {t("settings.desktopMobile.approved")}
          </Alert>
          <Button component={Link} to="/apps#devices">
            {t("apps.hub.devices")}
          </Button>
        </>
      ) : (
        <>
          <Typography color="text.secondary">
            {t("settings.desktopMobile.hint")}
          </Typography>
          {mobileError && <Alert severity="error">{mobileError}</Alert>}
          <TextField
            label={t("settings.desktopMobile.code")}
            value={desktopCode}
            onChange={(event) =>
              setDesktopCode(event.target.value.toUpperCase())
            }
            placeholder="FLN-7KQ9-PM2X"
            inputProps={{
              autoCapitalize: "characters",
              spellCheck: false,
            }}
            fullWidth
          />
          <TextField
            label={t("settings.mobile.confirmPassword")}
            type="password"
            value={desktopPassword}
            onChange={(event) => setDesktopPassword(event.target.value)}
            autoComplete="current-password"
            fullWidth
          />
          <Button
            variant="contained"
            startIcon={<DesktopIcon />}
            disabled={
              !desktopCode.trim() ||
              !desktopPassword ||
              approveDesktopMutation.isPending
            }
            onClick={() => approveDesktopMutation.mutate()}
          >
            {t("settings.desktopMobile.approve")}
          </Button>
        </>
      )}
    </Stack>
  );
}

export function Pairing() {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const [pairing, setPairing] = useState(null);
  const [mobileError, setMobileError] = useState("");
  const id = pairing?.id;
  const state = pairing?.state;
  useEffect(() => {
    if (!id || !["pending", "scanned", "approved"].includes(state)) return;
    let active = true;
    let timer;
    async function poll() {
      try {
        const next = await mobileRequest("pairings/" + id);
        if (!active) return;
        setPairing((current) =>
          current?.state === state ? { ...current, ...next } : current
        );
      } catch (error) {
        if (active) setMobileError(error.message);
      }
      if (active) timer = window.setTimeout(poll, 1000);
    }
    timer = window.setTimeout(poll, 1000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id, state]);

  const createPairingMutation = useMutation({
    mutationFn: () =>
      mobileRequest("pairings", { method: "POST", payload: { password } }),
    onSuccess: (result) => {
      setPairing(result);
      setPassword("");
      setMobileError("");
    },
    onError: (error) => setMobileError(error.message),
  });

  const approvePairingMutation = useMutation({
    mutationFn: (approve) =>
      mobileRequest(`pairings/${pairing.id}/approve`, {
        method: "POST",
        payload: { approve, verification_code: pairing.verification_code },
      }),
    onSuccess: (result) => setPairing((current) => ({ ...current, ...result })),
    onError: (error) => setMobileError(error.message),
  });

  return (
    <Stack
      id="frontline-pairing"
      gap={2}
      sx={{ "& .MuiButton-root": { whiteSpace: "normal" }, maxWidth: 680 }}
    >
      {mobileError && <Alert severity="error">{mobileError}</Alert>}
      <Alert severity="info" variant="outlined">
        {t("settings.mobile.pairingWarning")}
      </Alert>
      {state === "consumed" && (
        <Alert severity="success">{t("settings.mobile.status.consumed")}</Alert>
      )}
      {state === "denied" && (
        <Alert severity="warning">{t("settings.mobile.status.denied")}</Alert>
      )}
      {!pairing || ["consumed", "denied"].includes(pairing.state) ? (
        <Stack
          data-theme-surface="panel"
          direction="column"
          sx={{ minWidth: 0, gap: 1.5 }}
        >
          <TextField
            label={t("settings.mobile.confirmPassword")}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            fullWidth
          />
          <Button
            variant="contained"
            startIcon={<QrCodeIcon />}
            disabled={!password || createPairingMutation.isPending}
            onClick={() => createPairingMutation.mutate()}
          >
            {t("settings.mobile.createQr")}
          </Button>
        </Stack>
      ) : (
        <Stack
          data-theme-surface="panel"
          direction={{ xs: "column", lg: "row" }}
          alignItems="center"
          sx={{ minWidth: 0, gap: 1.5 }}
        >
          {pairing.qr_payload && pairing.state === "pending" && (
            <Box
              sx={{
                bgcolor: "white",
                p: 2,
                borderRadius: 1,
                maxWidth: "100%",
                "& svg": {
                  display: "block",
                  maxWidth: "100%",
                  height: "auto",
                },
              }}
            >
              <QRCodeSVG value={pairing.qr_payload} size={224} level="Q" />
            </Box>
          )}
          <Stack
            spacing={1}
            sx={{
              minWidth: 0,
              maxWidth: "100%",
              overflowWrap: "anywhere",
            }}
          >
            <Chip
              label={`${t("settings.mobile.statusLabel")}: ${t(
                `settings.mobile.status.${pairing.state}`,
                { defaultValue: pairing.state }
              )}`}
              color="primary"
              variant="outlined"
            />
            {pairing.state === "pending" && (
              <Typography color="text.secondary">
                {t("settings.mobile.scanCode")}
              </Typography>
            )}
            {pairing.state === "scanned" && (
              <>
                <Typography variant="h3" sx={{ letterSpacing: 6 }}>
                  {pairing.verification_code}
                </Typography>
                <Typography>
                  {pairing.device_name} · {pairing.platform}
                </Typography>
                <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
                  <Button
                    variant="contained"
                    disabled={approvePairingMutation.isPending}
                    onClick={() => approvePairingMutation.mutate(true)}
                  >
                    {t("settings.mobile.approve")}
                  </Button>
                  <Button
                    color="error"
                    disabled={approvePairingMutation.isPending}
                    onClick={() => approvePairingMutation.mutate(false)}
                  >
                    {t("settings.mobile.deny")}
                  </Button>
                </Stack>
              </>
            )}
            {pairing.state === "approved" && (
              <Typography>{t("settings.mobile.approved")}</Typography>
            )}
          </Stack>
        </Stack>
      )}
      <Button
        component="a"
        href="https://webapp.fln.gg"
        target="_blank"
        rel="noreferrer"
        endIcon={<Launch />}
      >
        {t("apps.frontline.open")}
      </Button>
    </Stack>
  );
}

function Configuration({ bootstrap }) {
  const { t } = useTranslation();
  return (
    <>
      {bootstrap?.mobile_configuration &&
        bootstrap.user?.permissions?.includes(
          "api.can_manage_all_mobile_devices"
        ) && (
          <Box component="details" sx={{ mt: 2 }}>
            <Typography
              component="summary"
              sx={{ cursor: "pointer", py: 1.5, fontWeight: 600 }}
            >
              {t("settings.mobile.installationConfiguration")}
            </Typography>
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
              <Chip
                label={`${t("settings.mobile.url")}: ${
                  bootstrap.mobile_configuration.public_base_url
                }`}
              />
              <Chip
                label={`${t(
                  "settings.mobile.triggers"
                )}: ${bootstrap.mobile_configuration.incident_triggers.join(
                  ", "
                )}`}
              />
              <Chip
                label={`${t("settings.mobile.retention")}: ${
                  bootstrap.mobile_configuration.incident_retention_days
                } ${t("settings.mobile.days")}`}
              />
              <Chip
                color={
                  bootstrap.mobile_configuration.push_relay_configured
                    ? "success"
                    : "default"
                }
                label={
                  bootstrap.mobile_configuration.push_relay_configured
                    ? t("settings.mobile.pushConfigured")
                    : t("settings.mobile.pushDisabled")
                }
              />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {t("settings.mobile.configurationHint")}
            </Typography>
          </Box>
        )}
    </>
  );
}

export function DeviceList() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [selected, setSelected] = useState(null);
  // Device metadata belongs to the current account and must not persist between sessions.
  const options = (path) => ({
    queryKey: ["app-devices", user?.username, path],
    queryFn: () => mobileRequest(path),
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });
  const devices = useQuery(options("devices"));
  const bootstrap = useQuery(options("bootstrap"));
  const revoke = useMutation({
    mutationFn: (id) => mobileRequest("devices/" + id, { method: "DELETE" }),
    onSuccess: async () => {
      setSelected(null);
      toast.success(t("settings.mobile.deviceRevoked"));
      await devices.refetch();
    },
  });
  return (
    <Stack id="crcon-devices" gap={1.5}>
      <Typography color="text.secondary">
        {t("apps.hub.devicesInfo")}
      </Typography>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        flexWrap="wrap"
      >
        <Typography fontWeight={650}>
          {t("settings.mobile.myDevices")}
        </Typography>
        <Button
          startIcon={<Refresh />}
          disabled={devices.isFetching}
          onClick={() => devices.refetch()}
        >
          {t("common.refresh")}
        </Button>
      </Stack>
      {devices.isFetching && (
        <LinearProgress aria-label={t("common.loading")} />
      )}
      {devices.isError ? (
        <Alert severity="error">{devices.error.message}</Alert>
      ) : devices.data?.length === 0 ? (
        <Typography color="text.secondary">
          {t("settings.mobile.noDevices")}
        </Typography>
      ) : (
        devices.data?.map((device) => (
          <Box
            key={device.id}
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "auto minmax(0,1fr)",
                lg: "auto minmax(0,1fr) auto",
              },
              columnGap: 1.5,
              alignItems: "center",
              py: 1,
              borderTop: 1,
              borderColor: "divider",
            }}
          >
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: "12px",
                color: device.revoked_at ? "text.disabled" : "primary.main",
                bgcolor: device.revoked_at ? "action.hover" : "action.selected",
                display: "grid",
                placeItems: "center",
              }}
            >
              {device.platform?.toLowerCase() === "windows" ? (
                <DesktopIcon />
              ) : (
                <PhoneIcon />
              )}
            </Box>
            <Box>
              <Typography sx={{ fontSize: 16, fontWeight: 650 }}>
                {device.name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                <Box component="span" sx={{ textTransform: "capitalize" }}>
                  {device.platform}
                </Box>{" "}
                · {device.username}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {device.last_seen_at
                  ? t("settings.mobile.lastSeen") +
                    " " +
                    new Date(device.last_seen_at).toLocaleString(
                      i18n.resolvedLanguage
                    )
                  : t("settings.mobile.neverUsed")}
              </Typography>
            </Box>
            <Box sx={{ gridColumn: { xs: 2, lg: 3 } }}>
              {device.revoked_at ? (
                <Chip label={t("settings.mobile.revoked")} />
              ) : (
                <Button
                  color="error"
                  onClick={() => {
                    revoke.reset();
                    setSelected(device);
                  }}
                >
                  {t("settings.mobile.revoke")}
                </Button>
              )}
            </Box>
          </Box>
        ))
      )}
      <Button
        component={Link}
        to="/apps#frontline-pairing"
        startIcon={<QrCodeIcon />}
        variant="outlined"
      >
        {t("apps.hub.pairing")}
      </Button>
      <Configuration bootstrap={bootstrap.data} />
      <Dialog
        open={Boolean(selected)}
        onClose={() => {
          if (!revoke.isPending) setSelected(null);
        }}
        aria-labelledby="revoke-title"
      >
        <DialogTitle id="revoke-title" sx={{ overflowWrap: "anywhere" }}>
          {t("apps.hub.revokeTitle", { name: selected?.name ?? "" })}
        </DialogTitle>
        <DialogContent>
          {t("apps.hub.revokeInfo")}
          {revoke.isError && (
            <Alert severity="error">{revoke.error.message}</Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap", "& button": { minHeight: 46 } }}>
          <Button
            autoFocus
            disabled={revoke.isPending}
            onClick={() => setSelected(null)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={!selected || revoke.isPending}
            onClick={() => revoke.mutate(selected.id)}
          >
            {t("settings.mobile.revoke")}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
