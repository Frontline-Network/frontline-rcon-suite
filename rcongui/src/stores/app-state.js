import { create } from "zustand";
import { persist } from "zustand/middleware";
import siteConfig from "@/config/siteConfig";
import { DEFAULT_APPEARANCE, normalizeAppearance } from "@/themes/appearance";
import { safeBrowserStorage } from "./safe-browser-storage";

const prefix = siteConfig.appName + ".";
const withPrefix = (key) => prefix + key;

// Ignore the former generated preset, but retain personalised offline caches.
// The account API is authoritative, including for deliberately saved gold.
function isLegacyDefault(value) {
  return (
    value?.preset === "frontline-gold" &&
    (!value.mode || value.mode === "dark") &&
    (!value.customAccent || value.customAccent === "#c59a4a") &&
    (!value.colorVision || value.colorVision === "standard") &&
    (!value.wardogsStyle || value.wardogsStyle === "rose") &&
    (!value.wardogsShortcuts ||
      JSON.stringify(value.wardogsShortcuts) ===
        JSON.stringify(DEFAULT_APPEARANCE.wardogsShortcuts))
  );
}

export const useAppStore = create(
  persist(
    (set, get) => ({
      appearance: DEFAULT_APPEARANCE,
      appearancePreview: null,
      appearanceDialogOpen: false,
      setAppearanceDialogOpen: (open) =>
        set({ appearanceDialogOpen: Boolean(open) }),
      appearanceByUser: {},
      activeAppearanceUser: null,
      selectAppearanceUser: (userKey) =>
        set((state) => {
          const normalizedKey = String(userKey || "").trim();
          if (!normalizedKey || normalizedKey === state.activeAppearanceUser) {
            return state;
          }
          return {
            activeAppearanceUser: normalizedKey,
            appearance: normalizeAppearance(
              state.appearanceByUser?.[normalizedKey] || DEFAULT_APPEARANCE
            ),
            appearancePreview: null,
          };
        }),
      hydrateAppearance: (value, userKey) =>
        set((state) => {
          const normalized = normalizeAppearance(value);
          const normalizedKey = String(
            userKey || state.activeAppearanceUser || ""
          ).trim();
          return {
            appearance: normalized,
            appearancePreview: null,
            ...(normalizedKey
              ? {
                  activeAppearanceUser: normalizedKey,
                  appearanceByUser: {
                    ...state.appearanceByUser,
                    [normalizedKey]: normalized,
                  },
                }
              : {}),
          };
        }),
      setAppearance: (value) =>
        set((state) => {
          const normalized = normalizeAppearance(value);
          const userKey = state.activeAppearanceUser;
          return {
            appearance: normalized,
            appearancePreview: null,
            appearanceByUser: userKey
              ? { ...state.appearanceByUser, [userKey]: normalized }
              : state.appearanceByUser,
          };
        }),
      setAppearancePreview: (value) =>
        set({ appearancePreview: value ? normalizeAppearance(value) : null }),
      clearAppearancePreview: () => set({ appearancePreview: null }),
      widthMode: "xl",
      toggleWidthMode: () =>
        set({ widthMode: get().widthMode === "xl" ? false : "xl" }),
      openDrawer: true,
      setDrawerOpen: (open) => set({ openDrawer: Boolean(open) }),
      toggleDrawer: () => set({ openDrawer: !get().openDrawer }),
      // Only persist the desktop rail. A phone starts with its modal closed,
      // including after rotation or returning from a different device.
      mobileMenuOpen: false,
      setMobileMenuOpen: (open) => set({ mobileMenuOpen: Boolean(open) }),
      toggleMobileMenu: () => set({ mobileMenuOpen: !get().mobileMenuOpen }),
      wardogsDrawerOpen: true,
      setWardogsDrawerOpen: (open) => set({ wardogsDrawerOpen: Boolean(open) }),
      toggleWardogsDrawer: () =>
        set({ wardogsDrawerOpen: !get().wardogsDrawerOpen }),
      // Persist which navigation groups are expanded.
      groupOpenState: {},
      toggleMenuGroupOpen: (groupName) =>
        set((state) => ({
          groupOpenState: {
            ...state.groupOpenState,
            [groupName]: !state.groupOpenState?.[groupName],
          },
        })),
    }),
    {
      name: withPrefix("app"),
      storage: safeBrowserStorage,
      version: 3,
      // Never restore another person's last theme before the account is known.
      // Version 2 also cached the generated gold default. Re-read that preset
      // from the account once so explicit choices are still honoured.
      migrate: (state, version) => {
        if (version >= 3) return state;
        const appearanceByUser = Object.fromEntries(
          Object.entries(state?.appearanceByUser || {}).filter(
            ([, value]) => value?.preset && !isLegacyDefault(value)
          )
        );
        return { ...state, appearanceByUser };
      },
      merge: (persisted, current) => ({
        ...current,
        ...persisted,
        appearance: DEFAULT_APPEARANCE,
        activeAppearanceUser: null,
        appearancePreview: null,
      }),
      partialize: (state) => ({
        appearanceByUser: state.appearanceByUser,
        widthMode: state.widthMode,
        openDrawer: state.openDrawer,
        wardogsDrawerOpen: state.wardogsDrawerOpen,
        groupOpenState: state.groupOpenState,
      }),
    }
  )
);
