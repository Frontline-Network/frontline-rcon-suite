import { alpha } from "@mui/material/styles";

// Shared compact surfaces, including controls portalled outside #main-content.
// Keep tables and code scrollable locally, leaving the page at viewport width.
export function mobileSurfaces(theme) {
  const { palette } = theme;
  return {
    [theme.breakpoints.down("md")]: {
      "& [data-testid='wardogs-navigation-panel']": {
        "& .MuiListItemText-primary": {
          textTransform: "none",
          fontSize: 16,
          lineHeight: 1.35,
        },
        "& .MuiListItemButton-root": { minHeight: 48, borderRadius: 10 },
        "& .MuiListItemButton-root[aria-expanded] .MuiListItemText-primary": {
          fontWeight: 600,
          color: palette.text.primary,
        },
      },
      "& .wardogs-login": {
        height: "auto",
        padding:
          "calc(16px + env(safe-area-inset-top)) calc(16px + env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left))",
        justifyContent: "safe center",
      },
      "& .wardogs-login-card": {
        flexShrink: 0,
        "& > .MuiStack-root:first-of-type": {
          minHeight: "clamp(82px, 18dvh, 156px)",
          padding: 18,
          alignItems: "flex-start",
          borderBottom: 0,
          background: `linear-gradient(180deg, rgba(0,0,0,.62), rgba(0,0,0,.04) 60%, ${palette.background.paper}), url(/frontline-ops-night.png) right 40% / cover`,
          color: "#fff",
          "& .MuiIconButton-root": { color: "inherit" },
        },
        "& > main": { padding: "12px 20px" },
        "& button[type='submit']:not(:disabled)": {
          minHeight: 50,
          fontSize: 16,
          backgroundColor: palette.primary.main,
          color: palette.primary.contrastText,
        },
      },
      "& #main-content > .MuiStack-root > .MuiContainer-root[data-mobile-aurora]:not([data-mobile-live])":
        {
          paddingTop: 0,
        },
      "& [data-mobile-aurora] .wardogs-page-content": {
        overflowWrap: "anywhere",
        "& > :first-child": { marginTop: 0 },
        "& h1": {
          fontSize: "clamp(24px, 7.5vw, 30px)",
          lineHeight: 1.16,
          fontWeight: 700,
          textTransform: "none",
          textWrap: "balance",
        },
        "& [data-testid='page-header']": {
          padding: "0 0 16px",
          margin: 0,
          gap: 12,
          flexWrap: "wrap",
          "& > *": { minWidth: 0, maxWidth: "100%" },
          "& > :first-child": { flex: "1 1 auto" },
          "& h1 + .MuiTypography-root": { marginTop: 6, lineHeight: 1.45 },
        },
        "& header[data-phone-heading], & .wardogs-workbench > header:has(h1)": {
          padding: "0 0 10px",
          gap: 8,
          margin: 0,
          flexWrap: "nowrap",
        },
        "& .wardogs-control-row": { padding: "14px 12px", gap: 12 },
        "& .wardogs-config-layout > .MuiStack-root": { marginBottom: 10 },
        "& [data-profile-body] > .MuiCard-root:has([aria-haspopup=dialog])": {
          background: "transparent",
          border: 0,
          padding: 0,
        },
        "& .wardogs-config-grid > .wardogs-config-fields, & .wardogs-workbench > .wardogs-panel > section":
          { padding: 12 },
        "& .wardogs-config-grid > .wardogs-config-summary": {
          padding: "10px 12px 2px",
        },
        "& .MuiToggleButton-root": { minHeight: 44, lineHeight: 1.3 },
        "& [data-phone-heading] .MuiButton-containedPrimary:not(:disabled), & .wardogs-template-workspace .MuiButton-containedPrimary:not(:disabled)":
          {
            backgroundColor: palette.primary.main,
            color: palette.primary.contrastText,
          },
        "& .MuiCheckbox-root": { minWidth: 44, minHeight: 44 },
        "& #players-section > .MuiStack-root:first-of-type": {
          padding: "4px 10px",
        },
        "& .wardogs-player-filters": { padding: 8 },
        "& .MuiTypography-caption": { fontSize: 13, lineHeight: 1.4 },
        "& .MuiTypography-body2": { fontSize: 14, lineHeight: 1.45 },
        "& .MuiButton-root": { fontSize: 14 },
        "& .MuiFormHelperText-root": { fontSize: 13, marginInline: 0 },
        "& .MuiInputLabel-root": { fontSize: 16 },
        "& .wardogs-control-header": { padding: "12px 14px" },
        "& .wardogs-template-workspace > aside, & .wardogs-template-workspace > form":
          {
            minWidth: 0,
            width: "100%",
            flexBasis: "auto",
          },
        "& .wardogs-live-team-table": { minWidth: 0 },
        "& .wardogs-completed-game": { padding: 0 },
        "& .MuiTabs-root": {
          borderBottom: 0,
          marginBottom: 14,
          maxWidth: "100%",
          "& .MuiTabs-scroller": {
            overflowX: "auto !important",
            scrollbarWidth: "thin",
          },
          "& .MuiTab-root": {
            padding: "10px 12px",
            minHeight: 46,
            minWidth: 72,
            flexShrink: 0,
            borderRadius: "10px",
            lineHeight: 1.3,
          },
          "& .MuiTab-root.Mui-selected": {
            color: palette.primary.main,
            background: alpha(palette.primary.main, 0.12),
          },
        },
        "& .MuiTableContainer-root": {
          maxWidth: "100%",
          overflowX: "auto",
          overscrollBehaviorX: "contain",
        },
        "& .MuiFormControlLabel-root": {
          minWidth: 0,
          maxWidth: "100%",
          minHeight: 44,
        },
        "& .MuiSwitch-root": { flexShrink: 0 },
        "& .MuiTableCell-root": { overflowWrap: "normal" },
        "& pre": { overflowX: "auto", maxWidth: "100%" },
        "& .MuiAlert-message, & .MuiFormControl-root, & .MuiFormControlLabel-label, & .MuiInputBase-root":
          { minWidth: 0, maxWidth: "100%" },
        "& .MuiChip-root": { maxWidth: "100%" },
        "& .wardogs-action-bar": {
          margin: "10px 0 0",
          "& .wardogs-action-buttons": {
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            "& > :only-child, & > :last-child:nth-of-type(odd)": {
              gridColumn: "1 / -1",
            },
            "& .MuiButton-root": {
              width: "100%",
              minWidth: 0,
              whiteSpace: "normal",
              padding: "8px",
              minHeight: 46,
              height: "auto",
            },
          },
          "&[data-static]": { position: "static" },
          "&:not([data-static])": {
            maxHeight: "42dvh",
            overflowY: "auto",
            overscrollBehavior: "contain",
          },
          "&:has(> .wardogs-control-action-status)": {
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
            gap: 8,
            "& > .wardogs-control-action-status": { gridColumn: "1 / -1" },
            "& > .MuiButton-root": { minWidth: 0, margin: 0 },
          },
          "& .MuiButton-containedPrimary:not(:disabled)": {
            backgroundColor: palette.primary.main,
            color: palette.primary.contrastText,
          },
          padding: "10px 12px",
          borderRadius: "12px !important",
        },
      },
      "& .MuiButton-root, & .MuiListItemButton-root, & .MuiMenuItem-root, & .MuiOutlinedInput-root, & .MuiAccordionSummary-root":
        {
          minHeight: 44,
        },
      "& .MuiButton-root": {
        lineHeight: 1.3,
        whiteSpace: "normal",
        overflowWrap: "anywhere",
      },
      "& .MuiMenuItem-root": { whiteSpace: "normal", overflowWrap: "anywhere" },
      "& #votemap-default-method": {
        whiteSpace: "normal",
        overflowWrap: "anywhere",
        height: "auto",
        lineHeight: 1.4,
      },
      "& .MuiIconButton-root:not(.MuiAutocomplete-popupIndicator):not(.MuiAutocomplete-clearIndicator)":
        {
          minWidth: 44,
          minHeight: 44,
        },
      "& .MuiInputBase-root input, & .MuiInputBase-root textarea, & .MuiSelect-select":
        { fontSize: 16 },
      "& .MuiOutlinedInput-root, & .MuiButton-root": {
        borderRadius: "10px !important",
      },
      "& .MuiDialog-paperFullScreen": {
        paddingTop: "env(safe-area-inset-top)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
        paddingBottom: "env(safe-area-inset-bottom)",
      },
      "& .MuiDialog-paper:not(.MuiDialog-paperFullScreen)": {
        maxWidth: "calc(100% - 16px)",
        maxHeight:
          "calc(100% - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 16px)",
        margin: 8,
      },
      "& .MuiDialogContent-root": {
        overscrollBehavior: "contain",
        overflowWrap: "anywhere",
      },
      "& .MuiDialogActions-root": { flexWrap: "wrap", rowGap: 6 },
    },
  };
}
