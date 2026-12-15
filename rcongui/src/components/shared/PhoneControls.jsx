import { Box, ButtonBase, Stack, alpha } from "@mui/material";
import { ChevronRightRounded } from "@mui/icons-material";

// Equally sized touch targets for short, mutually exclusive choices.
// Long labels wrap instead of disappearing behind a horizontal scroller.
export function PhoneSegments({
  label,
  options,
  value,
  onChange,
  fitLabels = false,
}) {
  return (
    <Stack
      direction="row"
      role="group"
      aria-label={label}
      sx={[
        phoneSegments,
        fitLabels && {
          flexWrap: "nowrap",
          "& > button": { flexBasis: "auto", minWidth: 0 },
        },
        options.length === 4 &&
          options.some(({ label }) => label.length > 7) && {
            "@media (max-width: 364px)": {
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0,1fr))",
            },
          },
        options.length > 3 && {
          "& > button": {
            flexBasis: "auto",
            paddingInline: 1.25,
            maxWidth: "100%",
          },
        },
      ]}
    >
      {options.map((item) => (
        <ButtonBase
          key={item.value}
          type="button"
          disabled={item.disabled}
          aria-pressed={item.value === value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </ButtonBase>
      ))}
    </Stack>
  );
}

export const phoneSegments = (theme) => ({
  minWidth: 0,
  width: "100%",
  flexWrap: "wrap",
  p: "3px",
  borderRadius: "12px",
  border: "1px solid",
  borderColor: "divider",
  bgcolor: "background.paper",
  gap: "3px",
  "& > button": {
    flex: "1 1 64px",
    px: 0.5,
    py: 0.75,
    minWidth: "min-content",
    maxWidth: "100%",
    minHeight: 44,
    fontSize: 15,
    fontWeight: 500,
    lineHeight: 1.2,
    overflowWrap: "break-word",
    borderRadius: "9px !important",
    border: "1px solid transparent",
    color: "text.secondary",
  },
  "& > button[aria-pressed=true]": {
    color: "text.primary",
    fontWeight: 700,
    borderColor: "primary.main",
    background: `linear-gradient(115deg,${alpha(
      theme.palette.primary.main,
      0.31
    )},${alpha(theme.palette.primary.main, 0.15)})`,
  },
  "& .Mui-disabled": { opacity: 0.55 },
});

export const phonePanel = {
  borderRadius: "15px",
  bgcolor: "background.paper",
  backgroundImage: "linear-gradient(125deg,#ffffff06,transparent)",
  border: "1px solid",
  borderColor: "divider",
  minWidth: 0,
};

export function PhoneRow({ icon, title, detail, end, sx, ...props }) {
  return (
    <ButtonBase
      type="button"
      {...props}
      sx={{
        width: "100%",
        minHeight: 57,
        py: 1.2,
        px: 0.5,
        gap: 1.3,
        textAlign: "left",
        borderBottom: (theme) => "1px solid " + theme.palette.divider,
        ...sx,
      }}
    >
      {icon}
      <Box
        component="span"
        sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}
      >
        <Box
          component="span"
          sx={{
            fontSize: 16,
            fontWeight: 650,
            display: "block",
            lineHeight: 1.3,
          }}
        >
          {title}
        </Box>
        {detail && (
          <Box
            component="span"
            sx={{
              display: "block",
              mt: 0.25,
              fontSize: 14,
              color: "text.secondary",
              lineHeight: 1.35,
            }}
          >
            {detail}
          </Box>
        )}
      </Box>
      {end}
      <ChevronRightRounded fontSize="small" />
    </ButtonBase>
  );
}

export function PhoneMetrics({ items }) {
  return (
    <Stack
      direction="row"
      sx={{ ...phonePanel, py: 1.5, alignItems: "stretch" }}
    >
      {items.map(([label, value]) => (
        <Box
          key={label}
          sx={{
            minWidth: 0,
            flex: 1,
            textAlign: "center",
            px: 0.5,
            "& + &": { borderLeft: "1px solid", borderColor: "divider" },
          }}
        >
          <Box
            sx={{
              fontFamily: "Montserrat,Roboto,sans-serif",
              fontWeight: 700,
              fontSize: "clamp(18px,5.8vw,25px)",
              lineHeight: 1.3,
            }}
          >
            {value ?? "–"}
          </Box>
          <Box sx={{ color: "text.secondary", fontSize: 13, mt: 0.25 }}>
            {label}
          </Box>
        </Box>
      ))}
    </Stack>
  );
}
