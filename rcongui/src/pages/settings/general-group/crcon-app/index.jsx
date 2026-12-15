import { useLocation } from "react-router-dom";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  Grid2 as Grid,
  List,
  ListItem,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  Cached as CacheIcon,
  DesktopWindows as DesktopIcon,
  Link as LinkIcon,
  PhoneAndroid as PhoneIcon,
  QrCode2 as QrCodeIcon,
} from "@mui/icons-material";
import { useMutation } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { cmd, mobileRequest } from "@/utils/fetchUtils";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import PhoneUtilities from "./PhoneUtilities";
import { ControlPageLayout } from "../ControlPageLayout";

function CrconAppSettings({
  showFrontline = true,
  showUtilities = true,
  frontlinePresentation = false,
}) {
  const { t, i18n } = useTranslation();
  const phone = useAuroraPhone();
  const [password, setPassword] = useState("");
  const [desktopPassword, setDesktopPassword] = useState("");
  const [desktopCode, setDesktopCode] = useState("");
  const [pairing, setPairing] = useState(null);
  const [devices, setDevices] = useState([]);
  const [bootstrap, setBootstrap] = useState(null);
  const [mobileError, setMobileError] = useState("");
  const { hash, key } = useLocation();
  const [activeSection, setActiveSection] = useState(() =>
    !showFrontline
      ? "utilities"
      : new URLSearchParams(window.location.search).has("desktop_code")
      ? "desktop"
      : "pairing"
  );

  useEffect(() => {
    if (showFrontline && hash === "#frontline-pairing") {
      setActiveSection("pairing");
    }
  }, [showFrontline, hash, key]);

  const loadDevices = useCallback(async () => {
    try {
      const [nextDevices, nextBootstrap] = await Promise.all([
        mobileRequest("devices"),
        mobileRequest("bootstrap"),
      ]);
      setDevices(nextDevices);
      setBootstrap(nextBootstrap);
      setMobileError("");
    } catch (error) {
      setMobileError(error.message);
    }
  }, []);

  useEffect(() => {
    if (showFrontline) {
      loadDevices();
    }
  }, [loadDevices, showFrontline]);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get(
      "desktop_code"
    );
    if (code) {
      setDesktopCode(code.toUpperCase());
    }
  }, []);

  useEffect(() => {
    if (
      !showFrontline ||
      !pairing?.id ||
      !["pending", "scanned", "approved"].includes(pairing.state)
    ) {
      return undefined;
    }
    const timer = window.setInterval(async () => {
      try {
        const next = await mobileRequest(`pairings/${pairing.id}`);
        setPairing((current) => ({ ...current, ...next }));
        if (["consumed", "denied"].includes(next.state)) {
          loadDevices();
        }
      } catch (error) {
        setMobileError(error.message);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pairing?.id, pairing?.state, loadDevices, showFrontline]);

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
    onSuccess: async () => {
      setDesktopPassword("");
      setMobileError("");
      toast.success(t("settings.desktopMobile.approved"));
      await loadDevices();
    },
    onError: (error) => setMobileError(error.message),
  });

  const revokeDevice = async (deviceId) => {
    try {
      await mobileRequest(`devices/${deviceId}`, { method: "DELETE" });
      await loadDevices();
      toast.success(t("settings.mobile.deviceRevoked"));
    } catch (error) {
      toast.error(error.message);
    }
  };

  // Flush Cache Mutation
  const flushCacheMutation = useMutation({
    mutationFn: () => cmd.CLEAR_APPLICATION_CACHE({ throwRouteError: false }),
    onSuccess: () => {
      toast.success(t("settings.mobile.cacheFlushed"));
    },
    onError: (error) => {
      toast.error(`${t("settings.mobile.cacheFlushFailed")}: ${error.message}`);
    },
  });

  // Reconnect Gameserver Mutation
  const reconnectMutation = useMutation({
    mutationFn: () => cmd.RECONNECT_GAME_SERVER({ throwRouteError: false }),
    onSuccess: () => {
      toast.success(t("settings.mobile.reconnected"));
    },
    onError: (error) => {
      toast.error(`${t("settings.mobile.reconnectFailed")}: ${error.message}`);
    },
  });

  const handleFlushCache = () => {
    flushCacheMutation.mutate();
  };

  const handleReconnect = () => {
    reconnectMutation.mutate();
  };

  const frontlineCardSx = (theme) => ({
    border: "1px solid",
    borderColor: frontlinePresentation ? "primary.main" : "divider",
    borderRadius: 0,
    boxShadow: "none",
    background: frontlinePresentation
      ? `linear-gradient(125deg, ${theme.palette.background.paper} 0%, ${theme.palette.action.hover} 100%)`
      : theme.palette.background.paper,
  });
  const frontlineSectionSx = {
    p: { xs: 1.5, md: 2 },
    border: "1px solid",
    borderColor: "divider",
    borderRadius: 0,
    bgcolor: "background.default",
  };
  if (phone && showUtilities && !showFrontline) {
    return (
      <PhoneUtilities
        cache={flushCacheMutation}
        reconnect={reconnectMutation}
      />
    );
  }

  const sections = [
    showFrontline && {
      key: "pairing",
      label: t("settingsPanels.mobile.pairing"),
    },
    showFrontline && {
      key: "desktop",
      label: t("settings.desktopMobile.title"),
    },
    showFrontline && {
      key: "devices",
      label: t("settingsPanels.mobile.devices"),
    },
    showUtilities && {
      key: "utilities",
      label: t("settingsPanels.mobile.utilities"),
    },
  ].filter(Boolean);
  const sectionDisplay = (key) =>
    phone && activeSection !== key ? "none" : "flex";
  const selectSection = (key) => {
    setActiveSection(key);
    if (phone) {
      document
        .getElementById("frontline-pairing")
        ?.scrollIntoView({ block: "start" });
      return;
    }
    window.requestAnimationFrame(() => {
      document
        .getElementById(`crcon-${key}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <ControlPageLayout
      sections={sections}
      active={activeSection}
      onChange={selectSection}
    >
      <Grid
        container
        spacing={1.5}
        sx={{
          p: phone ? 0 : 1.5,
          ...(phone && {
            overflowWrap: "anywhere",
            "& .MuiCardHeader-root": { display: "none" },
            "& .MuiCardContent-root": { p: "12px 0 !important" },
            "& .MuiCard-root": { border: "none", background: "transparent" },
            "& .MuiChip-label": { whiteSpace: "normal", py: 0.5 },
            "& .MuiChip-root": { height: "auto", maxWidth: "100%" },
            "& .MuiListItem-root": {
              display: "grid",
              gridTemplateColumns: "auto minmax(0,1fr)",
              px: 0,
            },
            "& .MuiListItemSecondaryAction-root": {
              position: "static",
              transform: "none",
              gridColumn: "2",
            },
            "& .MuiListItemText-primary": { overflowWrap: "anywhere" },
            "& .MuiButton-root": {
              minHeight: 46,
              width: "100%",
              whiteSpace: "normal",
            },
          }),
          "& .MuiButton-root, & .MuiCard-root, & .MuiOutlinedInput-root, & .MuiChip-root":
            {
              borderRadius: phone ? "12px" : 0,
            },
        }}
      >
        {showFrontline && (
          <Grid id="crcon-pairing" size={12} sx={{ scrollMarginTop: 96 }}>
            <Card elevation={0} sx={frontlineCardSx}>
              <CardHeader
                avatar={<QrCodeIcon color="primary" />}
                title={t("settings.mobile.title")}
                subheader={t("settings.mobile.subtitle")}
                sx={frontlinePresentation ? { pb: 2 } : undefined}
              />
              <Divider flexItem />
              <CardContent
                sx={frontlinePresentation ? { p: { xs: 2, md: 3 } } : undefined}
              >
                <Stack spacing={2}>
                  {mobileError && <Alert severity="info">{mobileError}</Alert>}
                  <Stack gap={1.5} sx={{ display: sectionDisplay("pairing") }}>
                    <Alert
                      severity={frontlinePresentation ? "info" : "warning"}
                      variant={frontlinePresentation ? "outlined" : "standard"}
                    >
                      {t("settings.mobile.pairingWarning")}
                    </Alert>
                    {!pairing ||
                    ["consumed", "denied"].includes(pairing.state) ? (
                      <Stack
                        data-theme-surface="panel"
                        direction={{ xs: "column", sm: "row" }}
                        spacing={2}
                        sx={frontlineSectionSx}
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
                          disabled={
                            !password || createPairingMutation.isPending
                          }
                          onClick={() => createPairingMutation.mutate()}
                        >
                          {t("settings.mobile.createQr")}
                        </Button>
                      </Stack>
                    ) : (
                      <Stack
                        data-theme-surface="panel"
                        direction={{ xs: "column", md: "row" }}
                        spacing={3}
                        alignItems="center"
                        sx={frontlineSectionSx}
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
                            <QRCodeSVG
                              value={pairing.qr_payload}
                              size={224}
                              level="Q"
                            />
                          </Box>
                        )}
                        <Stack
                          spacing={1}
                          sx={{
                            minWidth: { xs: 0, md: 280 },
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
                              <Typography
                                variant="h3"
                                sx={{ letterSpacing: 6 }}
                              >
                                {pairing.verification_code}
                              </Typography>
                              <Typography>
                                {pairing.device_name} · {pairing.platform}
                              </Typography>
                              <Stack
                                direction={{ xs: "column", md: "row" }}
                                spacing={1}
                              >
                                <Button
                                  variant="contained"
                                  onClick={() =>
                                    approvePairingMutation.mutate(true)
                                  }
                                >
                                  {t("settings.mobile.approve")}
                                </Button>
                                <Button
                                  color="error"
                                  onClick={() =>
                                    approvePairingMutation.mutate(false)
                                  }
                                >
                                  {t("settings.mobile.deny")}
                                </Button>
                              </Stack>
                            </>
                          )}
                          {pairing.state === "approved" && (
                            <Typography>
                              {t("settings.mobile.approved")}
                            </Typography>
                          )}
                        </Stack>
                      </Stack>
                    )}
                  </Stack>
                  {!phone && <Divider />}
                  <Stack
                    data-theme-surface="panel"
                    id="crcon-desktop"
                    spacing={2}
                    sx={{
                      ...frontlineSectionSx,
                      scrollMarginTop: 96,
                      display: sectionDisplay("desktop"),
                    }}
                  >
                    <Stack direction="row" spacing={1} alignItems="center">
                      <DesktopIcon color="primary" />
                      <Typography variant="h6">
                        {t("settings.desktopMobile.title")}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {t("settings.desktopMobile.hint")}
                    </Typography>
                    <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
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
                        onChange={(event) =>
                          setDesktopPassword(event.target.value)
                        }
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
                    </Stack>
                  </Stack>

                  {!phone && <Divider />}
                  <Stack
                    data-theme-surface="panel"
                    id="crcon-devices"
                    spacing={2}
                    sx={{
                      ...frontlineSectionSx,
                      scrollMarginTop: 96,
                      display: sectionDisplay("devices"),
                    }}
                  >
                    {bootstrap?.user?.permissions?.includes(
                      "api.can_manage_all_mobile_devices"
                    ) && (
                      <>
                        <Typography variant="h6">
                          {t("settings.mobile.installationConfiguration")}
                        </Typography>
                        <Stack
                          direction="row"
                          spacing={1}
                          useFlexGap
                          flexWrap="wrap"
                        >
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
                              bootstrap.mobile_configuration
                                .incident_retention_days
                            } ${t("settings.mobile.days")}`}
                          />
                          <Chip
                            color={
                              bootstrap.mobile_configuration
                                .push_relay_configured
                                ? "success"
                                : "default"
                            }
                            label={
                              bootstrap.mobile_configuration
                                .push_relay_configured
                                ? t("settings.mobile.pushConfigured")
                                : t("settings.mobile.pushDisabled")
                            }
                          />
                        </Stack>
                        <Typography variant="body2" color="text.secondary">
                          {t("settings.mobile.configurationHint")}
                        </Typography>
                      </>
                    )}
                    <Typography variant="h6">
                      {t("settings.mobile.myDevices")}
                    </Typography>
                    {devices.length === 0 ? (
                      <Typography color="text.secondary">
                        {t("settings.mobile.noDevices")}
                      </Typography>
                    ) : (
                      <List disablePadding>
                        {devices.map((device) => (
                          <ListItem
                            key={device.id}
                            divider
                            secondaryAction={
                              !device.revoked_at && (
                                <Button
                                  color="error"
                                  onClick={() => revokeDevice(device.id)}
                                >
                                  {t("settings.mobile.revoke")}
                                </Button>
                              )
                            }
                          >
                            <PhoneIcon
                              sx={{ mr: 2 }}
                              color={device.revoked_at ? "disabled" : "action"}
                            />
                            <ListItemText
                              primary={`${device.name} · ${device.username}`}
                              secondary={`${device.platform} · ${
                                device.last_seen_at
                                  ? `${t(
                                      "settings.mobile.lastSeen"
                                    )} ${new Date(
                                      device.last_seen_at
                                    ).toLocaleString(i18n.resolvedLanguage)}`
                                  : t("settings.mobile.neverUsed")
                              }${
                                device.revoked_at
                                  ? ` · ${t("settings.mobile.revoked")}`
                                  : ""
                              }`}
                            />
                          </ListItem>
                        ))}
                      </List>
                    )}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* Flush Cache Card */}
        {showUtilities && (
          <Grid
            id="crcon-utilities"
            size={{ xs: 12, md: 6 }}
            sx={{ scrollMarginTop: 96 }}
          >
            <Card
              elevation={0}
              sx={{ border: "1px solid", borderColor: "divider" }}
            >
              <CardHeader
                avatar={<CacheIcon color="primary" />}
                title={t("settings.mobile.cacheTitle")}
                subheader={t("settings.mobile.cacheSubtitle")}
              />
              <Divider flexItem sx={{ mt: 1, mb: 2 }} />
              <CardContent>
                <Stack spacing={2}>
                  <Typography variant="body2" color="text.secondary">
                    {t("settings.mobile.cacheDescription")}
                  </Typography>
                  <Alert severity="warning">
                    {t("settings.mobile.cacheWarning")}
                  </Alert>
                  <Button
                    variant="contained"
                    color="warning"
                    onClick={handleFlushCache}
                    disabled={flushCacheMutation.isPending}
                    startIcon={<CacheIcon />}
                  >
                    {flushCacheMutation.isPending
                      ? t("settings.mobile.flushing")
                      : t("settings.mobile.flushCache")}
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* Reconnect Gameserver Card */}
        {showUtilities && (
          <Grid size={{ xs: 12, md: 6 }}>
            <Card
              elevation={0}
              sx={{ border: "1px solid", borderColor: "divider" }}
            >
              <CardHeader
                avatar={<LinkIcon color="primary" />}
                title={t("settings.mobile.connectionTitle")}
                subheader={t("settings.mobile.connectionSubtitle")}
              />
              <Divider flexItem sx={{ mt: 1, mb: 2 }} />
              <CardContent>
                <Stack spacing={2}>
                  <Typography variant="body2" color="text.secondary">
                    {t("settings.mobile.connectionDescription")}
                  </Typography>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={handleReconnect}
                    disabled={reconnectMutation.isPending}
                    startIcon={<LinkIcon />}
                  >
                    {reconnectMutation.isPending
                      ? t("settings.mobile.reconnecting")
                      : t("settings.mobile.reconnect")}
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>
    </ControlPageLayout>
  );
}

export default CrconAppSettings;
import "@/i18n/register-settings-panels";
