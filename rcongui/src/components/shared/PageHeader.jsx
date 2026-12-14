import { Box, Stack, Typography } from "@mui/material";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import MobileHeading from "./MobileHeading";
import { useId } from "react";

export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  mobileAction,
  titleId: providedTitleId,
}) {
  const generatedTitleId = useId();
  const titleId =
    providedTitleId || `page-title-${generatedTitleId.replace(/:/g, "")}`;

  if (useAuroraPhone()) {
    return (
      <Stack
        component="header"
        aria-labelledby={titleId}
        data-testid="page-header"
        data-phone-heading=""
      >
        <MobileHeading
          title={title}
          subtitle={subtitle}
          titleId={titleId}
          trailing={mobileAction}
        />
        {!mobileAction && actions && <Box>{actions}</Box>}
      </Stack>
    );
  }

  return (
    <Stack
      component="header"
      aria-labelledby={titleId}
      data-testid="page-header"
      direction={{ xs: "column", sm: "row" }}
      justifyContent="space-between"
      alignItems={{ xs: "stretch", sm: "flex-end" }}
      gap={2}
      sx={{
        mb: 2,
        pb: 1.5,
        borderBottom: "1px solid",
        borderColor: "divider",
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        {eyebrow && (
          <Typography
            variant="overline"
            color="primary.main"
            sx={{ fontWeight: 800, letterSpacing: "0.14em" }}
          >
            {eyebrow}
          </Typography>
        )}
        <Typography
          id={titleId}
          component="h1"
          variant="h4"
          sx={(theme) => ({
            fontFamily: '"Bahnschrift Condensed", "Arial Narrow", sans-serif',
            fontWeight: 800,
            letterSpacing: "0.045em",
            textTransform: "uppercase",
            lineHeight: 1,
            ...(theme.frontline.appearance.preset === "wardogs" && {
              ...theme.typography.h4,
            }),
          })}
        >
          {title}
        </Typography>
        {subtitle && (
          <Typography color="text.secondary" sx={{ mt: 0.75, maxWidth: 760 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && <Box sx={{ flexShrink: 0 }}>{actions}</Box>}
    </Stack>
  );
}
