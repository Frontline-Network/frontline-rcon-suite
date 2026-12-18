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
        padding: 0,
        justifyContent: "flex-start",
      },
      "& .wardogs-login-card": {
        flexShrink: 0,
        maxWidth: "none",
        width: "100%",
        border: 0,
        background: palette.background.default,
        boxShadow: "none",
        "& h1": {
          fontFamily: "Montserrat,Roboto,sans-serif",
          fontWeight: 700,
          fontSize: 31,
          letterSpacing: "-.035em",
        },
        "& > .MuiStack-root:first-of-type": {
          minHeight: "clamp(164px,35dvh,355px)",
          padding:
            "calc(16px + env(safe-area-inset-top)) calc(18px + env(safe-area-inset-right)) 0 calc(18px + env(safe-area-inset-left))",
          alignItems: "flex-start",
          borderBottom: 0,
          background: `linear-gradient(180deg, rgba(0,0,0,.62), rgba(0,0,0,.04) 60%, ${palette.background.default}), url(/backgrounds/aurora-foy.jpg) center / cover`,
          color: "#fff",
          "& .MuiIconButton-root": { color: "inherit" },
        },
        "& > main": {
          padding:
            "0 calc(18px + env(safe-area-inset-right)) 16px calc(18px + env(safe-area-inset-left))",
          maxWidth: 540,
          marginInline: "auto",
          marginTop: -44,
          zIndex: 1,
        },
        "& .MuiTextField-root": {
          marginTop: 16,
          marginBottom: 4,
          "& .MuiInputLabel-root": {
            position: "relative",
            transform: "none",
            maxWidth: "100%",
            fontSize: 15,
            fontWeight: 500,
            marginBottom: 6,
          },
          "& .MuiOutlinedInput-root": {
            minHeight: 52,
            borderRadius: 12,
            background: palette.background.paper,
          },
          "& .MuiInputBase-input": { fontSize: 16 },
          "& legend": { maxWidth: 0 },
        },
        "& button[type='submit']:not(:disabled)": {
          borderRadius: 12,
          minHeight: 50,
          fontSize: 16,
          backgroundColor: palette.primary.main,
          color: palette.primary.contrastText,
        },
      },
      "& #main-content > .MuiStack-root > .MuiContainer-root[data-mobile-aurora]:not([data-mobile-live])":
        {
          paddingTop: 0,
          paddingLeft: "calc(18px + env(safe-area-inset-left))",
          paddingRight: "calc(18px + env(safe-area-inset-right))",
        },
      "& #main-content > .MuiStack-root > .MuiContainer-root[data-mobile-live]":
        { padding: 0 },
      "& #main-content [data-mobile-aurora] .wardogs-page-content": {
        "& [data-mobile-heading]": { marginBottom: 10 },
        "& h1.MuiTypography-root": {
          fontFamily: "Montserrat,Roboto,sans-serif",
          letterSpacing: "-.035em",
          lineHeight: 1.15,
          fontWeight: 700,
          fontSize: "clamp(24px,7.95vw,31px)",
        },
        "& [data-mobile-heading][data-long] h1.MuiTypography-root": {
          fontSize: "clamp(20px,6.45vw,26px)",
        },
        "& .wardogs-campaign-workspace, & .wardogs-campaign-workspace .MuiCard-root":
          {
            background: "transparent",
            border: 0,
            padding: 0,
          },
        "& .wardogs-campaign-editor": { paddingInline: 0, paddingTop: 4 },
        "& .MuiPagination-ul": { justifyContent: "center", rowGap: 4 },
        "& .MuiPaginationItem-root:not(.MuiPaginationItem-ellipsis)": {
          minWidth: 44,
          minHeight: 44,
          marginInline: 1,
        },
        "& .MuiToggleButtonGroup-root": {
          backgroundColor: palette.background.paper,
          borderRadius: "12px !important",
          border: "1px solid " + palette.divider,
          padding: 3,
          gap: 3,
          "& .MuiToggleButton-root": {
            border: "1px solid transparent",
            borderRadius: "9px !important",
            fontSize: 15,
            lineHeight: 1.2,
            margin: 0,
            padding: "7px 6px",
            minWidth: 0,
            maxWidth: "100%",
          },
          "& .Mui-selected": {
            background: `linear-gradient(112deg,${alpha(
              palette.primary.main,
              0.32
            )},${alpha(palette.primary.main, 0.15)})`,
            color: palette.text.primary,
            borderColor: palette.primary.main,
            fontWeight: 600,
          },
        },
        "& .MuiOutlinedInput-root:not(.MuiInputBase-multiline)": {
          minHeight: 47,
        },
        "& .MuiListItemButton-root": { minHeight: 56 },
        "& .MuiListItemText-primary": { fontSize: 16, fontWeight: 600 },
        "& .MuiListItemText-secondary": { fontSize: 14, lineHeight: 1.35 },
        "& .MuiList-root": { paddingBlock: 0 },
        "& .wardogs-panel, & .wardogs-config-fields, & .wardogs-template-workspace":
          {
            background: "transparent",
            boxShadow: "none",
            border: "none",
            paddingInline: 0,
          },
        "& .wardogs-workbench > .wardogs-panel > section": { paddingInline: 0 },
        "& .wardogs-control-row": {
          padding: "13px 3px",
          borderRadius: "0 !important",
          background: "transparent",
          borderBottom: "1px solid " + palette.divider,
        },
        "& .wardogs-action-bar": {
          padding: "10px 0",
          background: palette.background.default,
          border: "none",
          boxShadow: "none",
        },
        "& .wardogs-action-bar .MuiButton-containedPrimary:not(:disabled)": {
          minHeight: 50,
          fontWeight: 700,
          fontSize: 16,
        },
        "& .MuiAlert-root": {
          borderRadius: "12px !important",
          padding: "5px 12px",
        },
        "& .MuiAlert-message": { fontSize: 14, lineHeight: 1.4 },
        "& .MuiChip-label": { fontSize: 13 },
        "& #players-section, & .wardogs-player-filters, & .wardogs-control-layout, & .wardogs-config-grid, & .wardogs-map-catalog, & .wardogs-map-catalog > .MuiBox-root, & .wardogs-template-workspace > aside, & [data-testid='integration-config-editor']":
          {
            border: "0 !important",
            background: "transparent !important",
            paddingInline: 0,
            boxShadow: "none",
          },
        "& .wardogs-template-workspace > aside > .MuiStack-root:first-of-type":
          {
            padding: "12px 0 10px",
            borderBottom: 0,
          },
        "& .wardogs-template-workspace > aside .MuiList-root": { padding: 0 },
        "& .wardogs-control-header": { padding: "12px 14px", borderRadius: 12 },
        "& .wardogs-control-row > div:first-of-type:not(* + *) > .MuiTypography-body2": {
          fontSize: 17,
          fontWeight: 700,
        },
        "& [data-testid='integration-config-editor'] > section": {
          padding: 14,
          borderRadius: "14px !important",
          "&:has(> button[aria-expanded=false])": {
            padding: 0,
            border: 0,
            background: "transparent",
          },
          "& > button[aria-expanded=false]": {
            minHeight: 58,
            fontSize: 16,
            margin: 0,
          },
        },
        "& .wardogs-config-fields > .MuiPaper-root": { paddingInline: 0 },
        "& [data-campaign]": {
          minHeight: 70,
          borderRadius: "14px !important",
          marginBottom: 8,
          padding: 14,
          border: "1px solid " + palette.divider,
          "&:before": { display: "none" },
          "&[aria-current]": {
            background: alpha(palette.primary.main, 0.14),
            borderColor: alpha(palette.primary.main, 0.5),
          },
        },
        "& [data-testid='audit-log-row']": {
          minHeight: 72,
          padding: "12px 4px",
          "& .MuiTypography-body2": { fontSize: 16, fontWeight: 600 },
        },
        "& .wardogs-journal, & .wardogs-joined-table": {
          border: 0,
          background: "transparent",
        },
        "& .wardogs-live-statistics .MuiToggleButton-root": { flex: 1 },
        "& .wardogs-map-filter": {
          paddingInline: 0,
          paddingBottom: 0,
          borderBottom: 0,
        },
        "& .wardogs-player-profile a.MuiLink-root, & .wardogs-player-profile a.MuiChip-root": {
          display: "inline-flex",
          alignItems: "center",
          minHeight: 44,
          minWidth: 44,
          maxWidth: "100%",
          overflowWrap: "anywhere",
        },
        "& .wardogs-player-profile [data-profile-body]": {
          "& > section.MuiCard-root": {
            background: "transparent",
            border: 0,
            padding: 0,
          },
        },
        "& .wardogs-autobalancer > .MuiStack-root:first-of-type": {
          marginBottom: 12,
        },
        "& .wardogs-filter-panel, & .wardogs-blacklist-filters, & .wardogs-profanity-workspace":
          {
            padding: 0,
            background: "transparent",
            border: 0,
            boxShadow: "none",
          },
        "& .wardogs-filter-panel": { overflow: "visible" },
        "& .wardogs-filter-panel > .MuiBox-root:first-of-type": { padding: 0 },
        "& .wardogs-blacklist-layout": { gap: 14 },
        "& .wardogs-profanity-workspace > .MuiBox-root > .MuiBox-root": {
          padding: "8px 0",
        },
        "& .wardogs-app-catalog .MuiCard-root > .MuiCardContent-root": {
          padding: 16,
          "& > .MuiStack-root > :last-child": { marginTop: 12, width: "100%" },
          "& > .MuiStack-root > .MuiStack-root:first-of-type:not(* + *) > .MuiBox-root:first-of-type:not(* + *)":
            { flexShrink: 0 },
        },
        "& [data-profile-body] > section.MuiCard-root > .MuiCardContent-root": {
          padding: "0 !important",
        },
        "& .wardogs-config-grid > .wardogs-config-nav": {
          padding: 0,
          border: 0,
          background: "transparent",
        },
        "& .wardogs-config-grid > .wardogs-config-summary": {
          padding: "12px 0 0",
          border: 0,
          background: "transparent",
        },
        "& .wardogs-config-grid > .wardogs-config-fields": {
          padding: "12px 0",
        },
        "& .MuiOutlinedInput-root": {
          borderRadius: "10px !important",
          backgroundColor: alpha(palette.text.primary, 0.047),
          "& .MuiOutlinedInput-notchedOutline": { borderRadius: "inherit" },
        },
        "& .wardogs-control-layout > .MuiButtonBase-root": { marginBottom: 10 },
        "& [data-testid='rotation-map-draft'], & [data-testid='rotation-map-catalog'], & [data-testid='votemap-selected-pool']":
          {
            padding: 0,
            border: 0,
            background: "transparent",
            "& > .MuiStack-root:first-of-type": { paddingInline: 0 },
          },
        "& .wardogs-app-catalog .MuiCard-root": {
          borderRadius: "16px !important",
          background: palette.background.paper,
          borderColor: palette.divider,
        },
        "& .wardogs-app-catalog .MuiButton-contained": {
          background: palette.primary.main,
          color: palette.primary.contrastText,
          fontWeight: 700,
          fontSize: 16,
          minHeight: 50,
        },
        "& .wardogs-app-page": { paddingTop: 0 },
        "& [data-sortable-rotation]": {
          display: "flex",
          flexDirection: "column-reverse",
          "& > .MuiStack-root": { paddingInline: 0 },
        },
        "& [data-mobile-heading][data-actions=both][data-long] h1.MuiTypography-root":
          {
            fontSize: "clamp(20px,6.1vw,26px)",
          },
        "& [data-phone-heading] [data-mobile-heading]": {
          marginBottom: 0,
          width: "100%",
        },
        "& [data-mobile-heading] > .MuiStack-root > .MuiIconButton-root": {
          flexShrink: 0,
        },
        "& [data-sortable-rotation] > .MuiBox-root": {
          minHeight: 0,
          "& > .MuiStack-root:only-child": { minHeight: 164 },
        },
        "& [data-testid='live-map-status']": {
          background: "transparent",
          border: 0,
          padding: 0,
          marginBottom: 6,
        },
        "& [data-testid='map-change-workbench'] > .wardogs-map-catalog": {
          paddingInline: 0,
        },
        "& [data-mobile-heading] .MuiIconButton-root": {
          color: palette.text.primary,
        },
        "& .wardogs-config-fields > .MuiStack-root, & .wardogs-control-layout > .MuiStack-root":
          { minWidth: 0 },
        "& .wardogs-system-diagnostics .wardogs-control-layout > .MuiBox-root > .MuiStack-root:has(.wardogs-workbench)": {
          paddingInline: 0,
        },
        "& .wardogs-workbench .wardogs-config-section[data-plain='true'][aria-label] > .MuiCardContent-root": { paddingTop: 0 },
        "& .wardogs-system-diagnostics .wardogs-workbench > header:not(:empty)": { padding: 0, marginBottom: 10 },
        "& .wardogs-system-diagnostics .MuiAccordionSummary-root": {
          minHeight: 66,
          paddingInline: 10,
        },
        "& .wardogs-system-diagnostics .MuiAccordionSummary-content": {
          minWidth: 0,
        },
        "& .wardogs-config-grid": { overflow: "visible" },
        "& [data-testid='evidence-collection'], & [data-testid='player-activity'], & [data-testid='player-history']":
          { gap: 12 },
        "& [data-profile-body] .MuiCard-root:has([data-testid='player-history']), & [data-profile-body] .MuiCard-root:has([data-testid='player-activity']), & [data-profile-body] .MuiCard-root:has([data-testid='evidence-collection'])":
          { border: 0, background: "transparent" },
        "& .wardogs-blacklist-layout [data-theme-surface='panel']": {
          borderRadius: "14px !important",
        },
        "& [data-phone-list]": {
          background: "transparent",
          padding: 0,
          border: 0,
          boxShadow: "none",
        },
        "& [data-phone-list] > * + *": {
          borderTop: "1px solid " + palette.divider,
        },
        "& [data-phone-footer]": {
          position: "sticky",
          bottom: "var(--mobile-action-offset)",
          background: palette.background.default,
          paddingBlock: 12,
          zIndex: 4,
          "& .MuiButton-root": {
            fontWeight: 650,
            minHeight: 50,
            fontSize: 16,
            width: "100%",
          },
        },
      },
      "& [data-mobile-aurora] .wardogs-page-content": {
        overflowWrap: "anywhere",
        "& > :first-of-type:not(* + *)": { marginTop: 0 },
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
          "& > :first-of-type:not(* + *)": { flex: "1 1 auto" },
          "& h1 + .MuiTypography-root": { marginTop: 6, lineHeight: 1.45 },
        },
        "& header[data-phone-heading], & .wardogs-workbench > header:has(h1)": {
          padding: "0 0 10px",
          gap: 8,
          margin: 0,
          flexWrap: "nowrap",
        },
        "& .wardogs-control-row": { gap: 12 },
        "& .wardogs-config-layout > .MuiStack-root": { marginBottom: 10 },
        "& [data-profile-body] > .MuiCard-root:has([aria-haspopup=dialog])": {
          background: "transparent",
          border: 0,
          padding: 0,
        },
        "& .wardogs-workbench > .wardogs-panel > section": { padding: "8px 0" },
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
        "& .wardogs-player-filters": { padding: 0 },
        "& .MuiTypography-caption": { fontSize: 13, lineHeight: 1.4 },
        "& .MuiTypography-body2": { fontSize: 14, lineHeight: 1.45 },
        "& .MuiButton-root": { fontSize: 14 },
        "& .MuiFormHelperText-root": { fontSize: 13, marginInline: 0 },
        "& .MuiInputLabel-root": { fontSize: 16 },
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
          backgroundColor: palette.background.paper,
          border: "1px solid " + palette.divider,
          borderRadius: "12px",
          padding: 3,
          "& .MuiTabs-indicator": { display: "none" },
          "& .MuiTabs-list": { gap: 3 },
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
            color: palette.text.primary,
            fontWeight: 650,
            boxShadow: "inset 0 0 0 1px " + palette.primary.main,
            background: alpha(palette.primary.main, 0.21),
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
        "& .MuiSwitch-switchBase .MuiSwitch-input": { width: "100%", left: 0 },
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
      "& .MuiAutocomplete-option": {
        minHeight: 48,
        whiteSpace: "normal",
        overflowWrap: "anywhere",
      },
      // Keep MUI's focus, keyboard and selection handling in portalled menus.
      "& .MuiMenu-root:has(> .MuiMenu-paper > :is([role='listbox'],[role='menu']))": {
        "& > .MuiBackdrop-root": { backgroundColor: "rgba(0,0,0,.5)" },
        "& > .MuiMenu-paper": {
          top: "auto !important",
          bottom: "0 !important",
          left: "0 !important",
          right: 0,
          width: "100%",
          minWidth: "0 !important",
          maxWidth: "min(100%,620px)",
          maxHeight: "min(78dvh, calc(100dvh - env(safe-area-inset-top)))",
          marginInline: "auto",
          borderRadius: "22px 22px 0 0 !important",
          transformOrigin: "center bottom !important",
          overscrollBehavior: "contain",
          backgroundColor: palette.background.paper,
          padding:
            "8px max(12px,env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left))",
        },
        "& .MuiMenuItem-root": {
          minHeight: 50,
          fontSize: 16,
          borderRadius: 12,
          padding: "10px 14px",
          gap: 8,
          "&.Mui-selected": {
            background: alpha(palette.primary.main, 0.14),
            color: palette.primary.main,
            fontWeight: 650,
          },
        },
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
      // Stack labels above fields so long translations stay readable while editing.
      "& :is([data-phone-sheet], .MuiDialogContent-root, .wardogs-config-fields, [data-testid='integration-config-editor'], [data-testid='config-guided-form'], [data-testid='name-kick-rules-editor'], .wardogs-control-layout, .wardogs-template-workspace, .wardogs-autosettings, [data-phone-form])": {
        "& .MuiFormControl-root:has(> .MuiInputLabel-root)": {
          minWidth: 0,
          "& > .MuiInputLabel-root": {
            position: "static", transform: "none", maxWidth: "100%",
            margin: "0 0 6px", fontSize: 14, fontWeight: 550, lineHeight: 1.35,
            pointerEvents: "auto", whiteSpace: "normal", overflowWrap: "anywhere",
          },
          "& > .MuiOutlinedInput-root": {
            minHeight: 50, backgroundColor: alpha(palette.text.primary,0.045),
            "& > fieldset > legend": { maxWidth: 0 },
          },
          "& > .MuiInputBase-root:not(.MuiOutlinedInput-root)": {marginTop: 0},
          "& > .MuiFormHelperText-root": {fontSize:13, marginInline:0, marginTop:5},
        },
        "& .MuiFormControlLabel-root": {
          minHeight: 46, marginInline:0, gap:6,
          "& .MuiFormControlLabel-label": {fontSize:15,lineHeight:1.35},
        },
        "& .MuiAutocomplete-tag.MuiChip-deletable": {minHeight:40, height:"auto", "& .MuiChip-label":{whiteSpace:"normal",overflowWrap:"anywhere"} },
      },
      "& [data-testid='name-kick-rules-editor'] .MuiStack-root:has(> .MuiTextField-root) > span:has(.MuiIconButton-root)": { alignSelf: "end", marginBottom: 3 },
      "& :is([data-testid='seed-vip-config-form'], [data-testid='seeding-config-form'], [data-testid='config-guided-form'], .wardogs-config-fields) :is(.MuiChip-clickable, .MuiChip-deletable)": {
        "& .MuiChip-deleteIcon": { boxSizing: "content-box", width: 20, height: 20, padding: 12, margin: 0 },
        minHeight: 44, height: "auto", minWidth: 44, borderRadius: "12px !important",
        "& .MuiChip-label": { padding: "6px 12px", whiteSpace: "normal", overflowWrap: "anywhere" },
      },
      "& [data-phone-entry]": {
        border: "0 !important", background: "transparent !important",
        padding: "2px 0 !important", minWidth: 0,
        gridTemplateColumns: "minmax(0,1fr) 46px", alignItems:"center",
        "& > .MuiIconButton-root": { minWidth:46, minHeight:46, color:palette.error.light, backgroundColor:alpha(palette.error.main,0.08), borderRadius: "12px !important" },
        "&[data-phone-entry='value'] > .MuiTypography-root":{gridColumn:"1 / -1"},
        "&[data-phone-entry='group']": {
           gridTemplateColumns:"minmax(0,1fr)", gap:10,
           "& > .MuiIconButton-root":{justifySelf:"end"},
        },
      },
      "& [data-phone-sheet]": {
        "& .MuiButton-root":{minHeight:48, fontSize:15, lineHeight:1.35},
        "& .MuiButton-containedPrimary:not(:disabled)":{backgroundColor:palette.primary.main, color:palette.primary.contrastText, fontWeight:700},
      },
      "& .MuiDialog-paperFullScreen": {
        paddingTop: "env(safe-area-inset-top)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
        paddingBottom: "env(safe-area-inset-bottom)",
      },
      "& .MuiDialog-container:has(> .MuiDialog-paper:not(.MuiDialog-paperFullScreen))":
        {
          alignItems: "flex-end",
          "& > .MuiDialog-paper": {
            width: "100%",
            maxWidth: 620,
            margin: 0,
            maxHeight: "calc(96dvh - env(safe-area-inset-top))",
            paddingBottom: "env(safe-area-inset-bottom)",
            paddingLeft: "env(safe-area-inset-left)",
            paddingRight: "env(safe-area-inset-right)",
            borderRadius: "22px 22px 0 0 !important",
            overflowWrap: "anywhere",
            overscrollBehavior: "contain",
          },
          "& .MuiDialogTitle-root": {
            fontSize: 20,
            fontWeight: 650,
            lineHeight: 1.3,
            padding: "18px 18px 12px",
          },
          "& .MuiDialogContent-root": { minWidth: 0, paddingInline: 18 },
          // MUI's touch calendar uses the full 320px on small phones.
          "& > .MuiDialog-paper:has(.MuiPickersLayout-root)": {
            minWidth: 0,
            borderInlineWidth: 0,
            "& .MuiDialogContent-root": { padding: 0 },
            "& .MuiPickersLayout-root": { marginInline: "auto", width: "fit-content", maxWidth: "100%" },
            "& .MuiDialogActions-root": { position: "sticky", bottom: 0, zIndex: 2, backgroundColor: palette.background.paper },
          },
          "& .MuiDialogActions-root": {
            padding: "10px 16px 14px",
            "& .MuiButton-root": {fontSize:16},
            "& .MuiButton-containedPrimary:not(:disabled)":{backgroundColor:palette.primary.main, color:palette.primary.contrastText,fontWeight:700},
            gap: 8,
            "& > .MuiButton-root": {
              minWidth: 0,
              minHeight: 48,
              margin: 0,
              flex: "1 1 auto",
              maxWidth: "100%",
            },
          },
        },
      "& .MuiDialogContent-root": {
        overscrollBehavior: "contain",
        overflowWrap: "anywhere",
      },
      "& .MuiDialogActions-root": { flexWrap: "wrap", rowGap: 6 },
    },
  };
}
