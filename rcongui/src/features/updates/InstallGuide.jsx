import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import AndroidIcon from "@mui/icons-material/Android";
import AppleIcon from "@mui/icons-material/Apple";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { guides } from "./install-guides.mjs";

export function InstallSteps({ lang, inDialog = false }) {
  const [device, setDevice] = useState(() =>
    /iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : "android"
  );
  const copy = guides[lang] ?? guides.en;
  const guide = copy[device];
  // Never encode the current page, query parameters, credentials or a pairing token.
  const address =
    window.location.protocol === "https:"
      ? new URL("/views/live", window.location.origin).href
      : null;

  return (
    <>
      {address ? (
        <Stack
          direction="row"
          spacing={2}
          alignItems="center"
          sx={{ display: { xs: "none", sm: "flex" }, mb: 2 }}
        >
          <Box
            sx={{
              flexShrink: 0,
              lineHeight: 0,
              bgcolor: "#fff",
              borderRadius: 2,
              p: 1,
            }}
          >
            <QRCodeSVG
              value={address}
              size={112}
              marginSize={4}
              title={address}
            />
          </Box>
          <Box>
            <Typography variant="body2">{copy.qr}</Typography>
            <Typography
              sx={{
                mt: 1,
                color: "primary.main",
                userSelect: "all",
                fontWeight: 600,
              }}
            >
              {address}
            </Typography>
          </Box>
        </Stack>
      ) : (
        <Alert severity="info" sx={{ mb: 2 }}>
          {copy.insecure}
        </Alert>
      )}
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={device}
        onChange={(_, value) => {
          if (value) setDevice(value);
        }}
        aria-label={copy.title}
        color="primary"
        sx={{
          "& .MuiToggleButton-root": {
            minHeight: 48,
            gap: 1,
            textTransform: "none",
          },
        }}
      >
        <ToggleButton
          value="android"
          autoFocus={inDialog && device === "android"}
        >
          <AndroidIcon fontSize="small" />
          Android
        </ToggleButton>
        <ToggleButton value="ios" autoFocus={inDialog && device === "ios"}>
          <AppleIcon fontSize="small" />
          iPhone
        </ToggleButton>
      </ToggleButtonGroup>
      <Typography component="h3" variant="h6" sx={{ mt: 2, fontWeight: 700 }}>
        {guide.title}
      </Typography>
      <Stack
        component="ol"
        aria-label={guide.title}
        sx={{ m: 0, p: 0, listStyle: "none" }}
      >
        {guide.steps.map(([title, detail], i) => (
          <Stack
            key={title}
            component="li"
            direction="row"
            gap={1.5}
            sx={{ py: 1.5, "& + li": { borderTop: 1, borderColor: "divider" } }}
          >
            <Box
              aria-hidden="true"
              sx={{
                width: 28,
                height: 28,
                flexShrink: 0,
                display: "grid",
                placeItems: "center",
                bgcolor: "primary.main",
                color: "primary.contrastText",
                borderRadius: "50%",
                fontWeight: 700,
              }}
            >
              {i + 1}
            </Box>
            <Box>
              <Typography component="h4" fontWeight={700}>
                {title}
              </Typography>
              <Typography
                color="text.secondary"
                sx={{ fontSize: ".94rem", mt: 0.5, lineHeight: 1.55 }}
              >
                {detail}
              </Typography>
            </Box>
          </Stack>
        ))}
      </Stack>
      <Box sx={{ mt: 1, p: 2, bgcolor: "action.hover", borderRadius: 2 }}>
        <Typography fontWeight={700}>{copy.help}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {guide.tip}
        </Typography>
      </Box>
    </>
  );
}

export default function InstallGuide({ lang, onBack, onClose }) {
  const copy = guides[lang] ?? guides.en;
  return (
    <>
      <DialogContent
        sx={{ px: { xs: 2.5, sm: 4 }, pt: 1, pb: 2, overflowWrap: "anywhere" }}
      >
        <Typography
          id="release-spotlight-title"
          component="h2"
          sx={{
            fontSize: { xs: "1.65rem", sm: "2.1rem" },
            fontWeight: 750,
            letterSpacing: "-.03em",
          }}
        >
          {copy.title}
        </Typography>
        <Typography
          id="release-spotlight-description"
          color="text.secondary"
          sx={{ mt: 0.5, mb: 2 }}
        >
          {copy.intro}
        </Typography>
        <InstallSteps lang={lang} inDialog />
      </DialogContent>
      <DialogActions
        sx={{
          px: { xs: 2.5, sm: 4 },
          py: 1.5,
          borderTop: 1,
          borderColor: "divider",
        }}
      >
        <Button
          onClick={onBack}
          startIcon={<ArrowBackIcon />}
          sx={{ minHeight: 48, mr: "auto" }}
        >
          {copy.back}
        </Button>
        <Button
          variant="contained"
          onClick={onClose}
          sx={{ px: 3, minHeight: 48 }}
        >
          {copy.done}
        </Button>
      </DialogActions>
    </>
  );
}
