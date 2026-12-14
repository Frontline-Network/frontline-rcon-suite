import { Box, Stack, alpha } from "@mui/material";
import { useGlobalStore } from "@/stores/global-state";
import { getMobileMapBanner } from "@/utils/map-images.mjs";

export const mobileGutters = {
  pl: "calc(16px + env(safe-area-inset-left))",
  pr: "calc(16px + env(safe-area-inset-right))",
};

// Aurora's desktop contained buttons are deliberately neutral. On touch
// screens, highlight just the primary action, respecting custom accents.
export const mobilePrimary = {
  "&&&:not(:disabled)": {
    bgcolor: "primary.main",
    color: "primary.contrastText",
    fontSize: 17,
    fontWeight: 700,
    minHeight: 50,
    borderRadius: "11px !important",
  },
};

export const mobileSearch = {
  border: "1px solid",
  borderColor: (theme) => alpha(theme.palette.text.primary, 0.23),
  borderRadius: "10px",
  bgcolor: (theme) => alpha(theme.palette.text.primary, 0.055),
  "& input::placeholder": { opacity: 0.8 },
  "& input": { fontSize: 16 },
};

export default function AuroraMapHeader({ children, title, action, id }) {
  const layer = useGlobalStore((state) => state.gameState?.current_map);
  const game = useGlobalStore(
    (state) => state.serverState?.game ?? state.status?.game
  );
  const banner = getMobileMapBanner(layer, game);
  return (
    <Box
      sx={(theme) => ({
        ...mobileGutters,
        position: "relative",
        isolation: "isolate",
        pt: "calc(8px + env(safe-area-inset-top))",
        pb: 1,
        background: "linear-gradient(160deg, #18212c, #394757 50%, #1b2532)",
        "&::after": {
          content: '""',
          position: "absolute",
          inset: 0,
          zIndex: -1,
          background: `linear-gradient(180deg, rgba(6,10,16,.68), rgba(6,10,16,.08) 49%, ${alpha(
            theme.palette.background.default,
            0.9
          )} 80%, ${theme.palette.background.default})`,
        },
      })}
    >
      {banner && (
        <Box
          key={banner}
          component="img"
          src={banner}
          alt=""
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
          sx={{
            position: "absolute",
            inset: 0,
            zIndex: -2,
            objectPosition: "center 40%",
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      )}
      <Box
        sx={{
          color: "#fff",
          textShadow: "0 1px 5px #000",
          minHeight: title
            ? "clamp(72px, 13dvh, 108px)"
            : "clamp(78px, 12dvh, 104px)",
        }}
      >
        {children}
      </Box>
      {title && (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{ minHeight: 44 }}
        >
          <Box
            component="h1"
            id={id}
            sx={{
              fontSize: "clamp(24px, 7.6vw, 30px)",
              lineHeight: 1.15,
              fontWeight: 750,
              m: 0,
            }}
          >
            {title}
          </Box>
          {action}
        </Stack>
      )}
    </Box>
  );
}
