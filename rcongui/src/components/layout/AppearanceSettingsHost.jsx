import { lazy, Suspense, useEffect, useState } from "react";
import { LinearProgress, useTheme } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useAppStore } from "@/stores/app-state";
import { cmd } from "@/utils/fetchUtils";

const AppearanceSettingsDialog = lazy(() =>
  import("./AppearanceSettingsDialog")
);

// Keep account synchronization and the preview dialog above the replaceable
// navigation shell so changing themes cannot discard an unsaved draft.
export default function AppearanceSettingsHost({ children }) {
  const { permissions } = useAuth();
  const userKey = permissions?.user_name;
  const selectUser = useAppStore((state) => state.selectAppearanceUser);
  const hydrate = useAppStore((state) => state.hydrateAppearance);
  const open = useAppStore((state) => state.appearanceDialogOpen);
  const setOpen = useAppStore((state) => state.setAppearanceDialogOpen);
  const renderedPreset = useTheme().frontline?.appearance?.preset;
  const cached = useAppStore((state) => state.appearanceByUser?.[userKey]);
  const [readyUser, setReadyUser] = useState(null);
  const query = useQuery({
    queryKey: ["user", "appearance", userKey],
    queryFn: cmd.GET_OWN_APPEARANCE,
    enabled: Boolean(userKey),
    refetchOnWindowFocus: false,
    retry: 1,
  });
  useEffect(() => {
    if (userKey) selectUser(userKey);
  }, [selectUser, userKey]);
  useEffect(() => {
    if (userKey && query.data) hydrate(query.data, userKey);
  }, [query.data, hydrate, userKey]);
  // Don't replace a freshly opened menu or player form when a first visit
  // retrieves a saved theme different from the default. A cached preference
  // can render immediately, and a slow settings server must not block work.
  useEffect(() => {
    if (!userKey || readyUser === userKey) return;
    if (query.isError || (cached && renderedPreset === cached.preset)) {
      setReadyUser(userKey);
      return;
    }
    const timer = window.setTimeout(() => setReadyUser(userKey), 1500);
    return () => window.clearTimeout(timer);
  }, [userKey, cached, renderedPreset, readyUser, query.isError]);

  if (userKey && readyUser !== userKey) return <LinearProgress />;
  return (
    <>
      {children}
      {open ? (
        <Suspense fallback={null}>
          <AppearanceSettingsDialog open onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
}
