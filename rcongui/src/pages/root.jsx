import * as React from "react";
import { Container, Box, Stack, useMediaQuery, useTheme } from "@mui/material";
import MobileBottomNavigation from "@/components/layout/MobileBottomNavigation";
import SideMenu from "@/components/layout/SideMenu";
import { ToastContainer } from "react-toastify";
import { Outlet, redirect, useLocation } from "react-router-dom";
import { cmd } from "@/utils/fetchUtils";
import "react-toastify/dist/ReactToastify.css";
import { ActionDialogProvider } from "@/hooks/useActionDialog";
import { PlayerSidebarProvider } from "@/hooks/usePlayerSidebar";
import { useAppStore } from "@/stores/app-state";
import NavigationProgress from "@/components/layout/NavigationProgress";
import { useTranslation } from "react-i18next";
import TitleManager from "@/features/title-manager/TitleManager";
import { SystemUsageProvider } from "@/features/system-usage/SystemUsageProvider";
import AppearanceSettingsHost from "@/components/layout/AppearanceSettingsHost";
import ReleaseHighlightsHost from "@/features/updates/ReleaseHighlightsHost";
import { themeBackground } from "@/themes/background";
const AppNavbar = React.lazy(() => import("@/components/layout/AppNavbar"));
const Header = React.lazy(() => import("@/components/layout/Header"));
const MobileMatchHeader = React.lazy(() =>
  import("@/components/layout/wardogs/MobileMatchHeader")
);
const WardogsToolbar = React.lazy(() =>
  import("@/components/layout/wardogs/WardogsToolbar")
);
const WardogsPageFrame = React.lazy(() =>
  import("@/components/layout/wardogs/WardogsPageFrame")
);

export const loader = async () => {
  return null;
};

export const action = async ({ request }) => {
  const { intent } = Object.fromEntries(await request.formData());

  if (intent === "logout") {
    const success = await cmd.LOGOUT();

    if (success) {
      return redirect("/login");
    }
  }
};

export default function Root() {
  const widthMode = useAppStore((state) => state.widthMode);
  const isWardogs = useTheme().frontline?.wardogsLayout;
  const { t } = useTranslation();
  const compact = useMediaQuery((theme) => theme.breakpoints.down("md"));
  const { pathname } = useLocation();
  const mobileAurora = isWardogs && compact;
  const mainRef = React.useRef(null);
  const [bannerActions, setBannerActions] = React.useState(null);
  // Routes share a scrolling <main>. Keep the position for filters and dialogs,
  // but start each new phone page at its own banner.
  React.useLayoutEffect(() => {
    if (mobileAurora && mainRef.current) mainRef.current.scrollTop = 0;
  }, [mobileAurora, pathname]);

  const mobileLive =
    mobileAurora && pathname.replace(/\/$/, "") === "/views/live";
  const openMenu = useAppStore((state) => state.toggleMobileMenu);
  const menuOpen = useAppStore((state) => state.mobileMenuOpen);
  const setMenuOpen = useAppStore((state) => state.setMobileMenuOpen);
  const desktopRail = useMediaQuery("(min-width: 1280px)");
  // Close on navigation or layout change, never on a lazy drawer's first
  // mount. A tap on More can happen while its module is still loading.
  React.useLayoutEffect(() => {
    setMenuOpen(false);
  }, [pathname, compact, desktopRail, setMenuOpen]);

  return (
    <SystemUsageProvider>
      <TitleManager />
      <AppearanceSettingsHost>
        <ReleaseHighlightsHost />
        <NavigationProgress />
        <Box
          component="a"
          href="#main-content"
          sx={(theme) => ({
            position: "fixed",
            top: 8,
            left: 8,
            zIndex: theme.zIndex.tooltip + 1,
            px: 2,
            py: 1,
            borderRadius: 1,
            bgcolor: "background.paper",
            color: "text.primary",
            border: "2px solid",
            borderColor: "primary.main",
            boxShadow: theme.shadows[8],
            transform: "translateY(-160%)",
            transition: theme.transitions.create("transform", {
              duration: theme.transitions.duration.shortest,
            }),
            "&:focus": {
              transform: "translateY(0)",
            },
          })}
        >
          {t("common.skipToContent")}
        </Box>
        <Box
          sx={{
            "--app-header-height": mobileAurora
              ? "0px"
              : {
                  xs: isWardogs ? "112px" : "108px",
                  sm: isWardogs ? "112px" : "108px",
                  md: "0px",
                },
            "--wardogs-gutter": "clamp(24px, 3.2vw, 72px)",
            "--mobile-bottom-nav-height": isWardogs
              ? "clamp(60px,10dvh,85px)"
              : "64px",
            "--mobile-action-offset": compact
              ? "calc(var(--mobile-bottom-nav-height) + env(safe-area-inset-bottom))"
              : "0px",
            display: "flex",
            minHeight: "100dvh",
          }}
        >
          <SideMenu />
          {!isWardogs && compact && (
            <React.Suspense fallback={null}>
              <AppNavbar />
            </React.Suspense>
          )}
          {isWardogs && compact && (
            <MobileBottomNavigation
              aurora
              onOpenMore={openMenu}
              moreOpen={menuOpen}
            />
          )}
          {/* Main content */}
          <Box
            component="main"
            id="main-content"
            ref={mainRef}
            tabIndex={-1}
            sx={(theme) => ({
              flexGrow: 1,
              backgroundColor: theme.palette.background.default,
              ...(!mobileAurora && themeBackground(theme)),
              scrollPaddingBottom: compact
                ? "calc(var(--mobile-bottom-nav-height) + env(safe-area-inset-bottom) + 12px)"
                : 0,
              minWidth: 0,
              overflow: "auto",
              ...(mobileAurora && { scrollbarWidth: "thin" }),
              height: "100dvh",
              scrollPaddingTop: "var(--app-header-height)",
            })}
          >
            <Stack
              sx={{
                alignItems: "center",
                mx: 0,
                pb: {
                  xs: "calc(var(--mobile-bottom-nav-height) + env(safe-area-inset-bottom) + 16px)",
                  md: 4,
                },
                // The phone banner scrolls with the page in both presets.
                pt: {
                  xs: mobileAurora
                    ? 0
                    : "calc(var(--app-header-height) + env(safe-area-inset-top))",
                  md: 0,
                },
                minHeight: "100%",
              }}
            >
              <React.Suspense fallback={null}>
                {mobileAurora &&
                  !mobileLive &&
                  !/^\/views\/live-map\/?$/.test(pathname) && (
                    <Box sx={{ width: "100%" }}>
                      <MobileMatchHeader actionsRef={setBannerActions} />
                    </Box>
                  )}
                {!compact && (isWardogs ? <WardogsToolbar /> : <Header />)}
              </React.Suspense>
              <Container
                data-mobile-aurora={mobileAurora || undefined}
                data-phone-path={mobileAurora ? pathname : undefined}
                data-mobile-live={mobileLive || undefined}
                maxWidth={isWardogs ? false : widthMode}
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  flexGrow: 1,
                  position: "relative",
                  minHeight: "100%",
                  px: { xs: 1.5, md: 2.5 },
                  ...(mobileAurora &&
                    !mobileLive && {
                      pl: "calc(18px + env(safe-area-inset-left))",
                      pr: "calc(18px + env(safe-area-inset-right))",
                    }),
                  pt: { xs: 1, md: 1.25 },
                  maxWidth: widthMode === false ? "none" : undefined,
                }}
              >
                <ActionDialogProvider>
                  <PlayerSidebarProvider>
                    {isWardogs ? (
                      <React.Suspense fallback={null}>
                        <WardogsPageFrame active={!mobileLive}>
                          <Outlet context={{ bannerActions }} />
                        </WardogsPageFrame>
                      </React.Suspense>
                    ) : (
                      <Outlet />
                    )}
                  </PlayerSidebarProvider>
                </ActionDialogProvider>
              </Container>
            </Stack>
          </Box>
        </Box>
        <ToastContainer />
      </AppearanceSettingsHost>
    </SystemUsageProvider>
  );
}
