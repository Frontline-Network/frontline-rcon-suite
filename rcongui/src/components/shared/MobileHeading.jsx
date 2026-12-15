import { useId, useState } from "react";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import InfoOutlined from "@mui/icons-material/InfoOutlined";
import { useTranslation } from "react-i18next";

export default function MobileHeading({
  title,
  subtitle,
  titleId,
  badge,
  trailing,
}) {
  const { t } = useTranslation();
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <Box
      data-mobile-heading=""
      data-actions={trailing && subtitle ? "both" : undefined}
      data-long={
        (typeof title === "string" &&
          (title.length > (trailing && subtitle ? 13 : 18) ||
            title.split(/\s/).some((w) => w.length > 15))) ||
        undefined
      }
      sx={{ minWidth: 0 }}
    >
      <Stack direction="row" alignItems="center" gap={1} minHeight={44}>
        <Typography
          id={titleId}
          component="h1"
          variant="h4"
          sx={{
            flex: 1,
            minWidth: 0,
            letterSpacing: "-.02em",
            hyphens: "auto",
            ...(typeof title === "string" &&
              (title.length > 18 ||
                title.split(/\s/).some((word) => word.length > 15)) && {
                "&&&&": { fontSize: "clamp(20px,6.45vw,26px)" },
              }),
          }}
        >
          {title}
        </Typography>
        {trailing}
        {subtitle && (
          <IconButton
            type="button"
            aria-label={t("common.information")}
            aria-expanded={show}
            aria-controls={id}
            onClick={() => setShow(!show)}
            sx={{ color: show ? "primary.main" : "text.secondary", mr: -0.75 }}
          >
            <InfoOutlined sx={{ fontSize: 21 }} />
          </IconButton>
        )}
      </Stack>
      {badge && <Box sx={{ pb: 0.5 }}>{badge}</Box>}
      {subtitle && (
        <Box
          id={id}
          hidden={!show}
          sx={{ color: "text.secondary", fontSize: 15, lineHeight: 1.5, pb: 1 }}
        >
          {subtitle}
        </Box>
      )}
    </Box>
  );
}
