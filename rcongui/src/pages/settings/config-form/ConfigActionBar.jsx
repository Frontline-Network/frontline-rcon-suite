import { ExpandMoreRounded } from "@mui/icons-material";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import {
  Box,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from "@mui/material";
import ActionResult from "@/components/shared/ActionResult";

const renderAction = (action, fallbackVariant, fullWidth = false) => {
  if (!action) return null;
  if (action.node) return action.node;

  return (
    <Button
      key={action.id || action.label}
      data-testid={action.testId}
      type={action.type || "button"}
      form={action.form}
      variant={action.variant || fallbackVariant}
      color={action.color || "primary"}
      size={action.size || "medium"}
      startIcon={
        action.loading ? (
          <CircularProgress color="inherit" size={16} />
        ) : (
          action.startIcon
        )
      }
      onClick={action.onClick}
      disabled={action.disabled || action.loading}
      fullWidth={fullWidth}
      sx={{ textTransform: "none", whiteSpace: "nowrap", ...action.sx }}
    >
      {action.loading && action.loadingLabel
        ? action.loadingLabel
        : action.label}
    </Button>
  );
};

export default function ConfigActionBar({
  stateLabel,
  stateDescription,
  stateIcon,
  primaryAction,
  secondaryActions = [],
  leading,
  dirty = false,
  dirtyLabel,
  sticky = true,
  mobileSticky = sticky,
  result,
  metaItems = [],
}) {
  const phone = useAuroraPhone();
  const compactStatus =
    phone &&
    stateLabel &&
    !dirty &&
    !result &&
    (stateDescription || metaItems.length > 0);
  return (
    <Box
      data-theme-surface="panel"
      component="footer"
      className="wardogs-action-bar"
      data-static={!sticky || !mobileSticky || (!dirty && !result) || undefined}
      sx={{
        position: sticky
          ? { xs: mobileSticky ? "sticky" : "static", md: "sticky" }
          : "static",
        bottom: sticky ? "var(--mobile-action-offset, 0px)" : "auto",
        zIndex: (theme) => theme.zIndex.appBar - 1,
        mt: 0,
        mx: { xs: -1, sm: 0 },
        px: { xs: 1.5, sm: 3 },
        py: { xs: 1.5, sm: 2 },
        border: "1px solid",
        borderTop: 0,
        borderColor: "divider",
        bgcolor: "background.paper",
        borderRadius: 0,
        boxShadow: sticky
          ? {
              xs: mobileSticky ? "0 -4px 12px rgba(0,0,0,0.06)" : 0,
              md: "0 -4px 12px rgba(0,0,0,0.06)",
            }
          : 0,
        "& .MuiButton-root": {
          width: { xs: "100%", md: "auto" },
          minHeight: { xs: 44, md: 36 },
        },
      }}
    >
      <ActionResult result={result} compact />
      <Stack
        className="wardogs-action-content"
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", md: "center" }}
        spacing={1.25}
        sx={{ mt: result ? 1.25 : 0 }}
      >
        <Stack
          className="wardogs-action-status"
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ minWidth: 0 }}
        >
          {stateIcon && !phone && (
            <Box
              sx={{
                display: "grid",
                placeItems: "center",
                flex: "0 0 auto",
                width: 30,
                height: 30,
                bgcolor: dirty ? "rgba(214, 170, 77, 0.08)" : "action.hover",
                borderRadius: 0,
              }}
            >
              {stateIcon}
            </Box>
          )}
          <Box sx={{ minWidth: 0, flex: phone ? 1 : undefined }}>
            <Box
              component={compactStatus ? "details" : "div"}
              sx={
                compactStatus
                  ? {
                      width: "100%",
                      "&[open] > summary .status-arrow": {
                        transform: "rotate(180deg)",
                      },
                      "&[open]": { pb: 1 },
                      "& .MuiTypography-caption": { fontSize: 14 },
                    }
                  : undefined
              }
            >
              {dirty && dirtyLabel && (
                <Typography
                  variant="overline"
                  color="warning.main"
                  data-testid="config-dirty-indicator"
                  sx={{ display: "block", textTransform: "none" }}
                >
                  {dirtyLabel}
                </Typography>
              )}
              {stateLabel && (
                <Typography
                  component={compactStatus ? "summary" : "div"}
                  variant="body2"
                  fontWeight={800}
                  sx={
                    compactStatus
                      ? {
                          cursor: "pointer",
                          minHeight: 48,
                          display: "flex",
                          gap: 1.25,
                          alignItems: "center",
                          fontSize: 15,
                          fontWeight: 550,
                          lineHeight: 1.35,
                          color: "text.secondary",
                          "&::-webkit-details-marker": { display: "none" },
                        }
                      : undefined
                  }
                >
                  {compactStatus && stateIcon}
                  {stateLabel}
                  {compactStatus && (
                    <ExpandMoreRounded
                      className="status-arrow"
                      sx={{ ml: "auto" }}
                    />
                  )}
                </Typography>
              )}
              {stateDescription && (
                <Typography variant="caption" color="text.secondary">
                  {stateDescription}
                </Typography>
              )}
              {metaItems.length > 0 && (
                <Stack
                  direction="row"
                  spacing={1}
                  useFlexGap
                  flexWrap="wrap"
                  sx={{ mt: 0.5 }}
                >
                  {metaItems.map((item) => (
                    <Stack
                      key={item.id || item.label}
                      direction="row"
                      spacing={0.5}
                      alignItems="baseline"
                      sx={{ minWidth: 0 }}
                    >
                      <Typography variant="overline" color="text.secondary">
                        {item.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        color={item.color || "text.primary"}
                        fontWeight={800}
                      >
                        {item.value}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Box>
            {leading}
          </Box>
        </Stack>

        <Box
          className="wardogs-action-buttons"
          sx={{
            display: { xs: "grid", md: "flex" },
            gridTemplateColumns:
              secondaryActions.length > 1 ? "repeat(2, minmax(0, 1fr))" : "1fr",
            gap: 1,
            flexShrink: 0,
            "& > :last-child": {
              gridColumn: secondaryActions.length > 1 ? "1 / -1" : "auto",
            },
          }}
        >
          {secondaryActions
            .filter((action) => !phone || dirty || !action.disabled)
            .map((action) => renderAction(action, "outlined", false))}
          {renderAction(
            primaryAction && !(phone && !dirty && primaryAction.disabled)
              ? {
                  ...primaryAction,
                  testId: primaryAction.testId || "config-save-button",
                }
              : null,
            "contained",
            false
          )}
        </Box>
      </Stack>
    </Box>
  );
}
