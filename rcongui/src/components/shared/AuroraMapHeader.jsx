import "@fontsource/montserrat/latin-700.css";
import { Box, Stack, alpha } from "@mui/material";
import { useGlobalStore } from "@/stores/global-state";
import { getMobileMapBanner } from "@/utils/map-images.mjs";

export const mobileGutters = {
  pl: "calc(18px + env(safe-area-inset-left))",
  pr: "calc(18px + env(safe-area-inset-right))",
};

// Aurora's desktop contained buttons are deliberately neutral. On touch
// screens, highlight just the primary action, respecting custom accents.
export const mobilePrimary = {
  "&&&:not(:disabled)": {
    bgcolor: "primary.main",
    color: "primary.contrastText",
    fontSize: 17,
    fontWeight: 700,
    minHeight: 52,
    borderRadius: "12px !important",
    backgroundImage: "linear-gradient(112deg,transparent,#fff2)",
  },
};

export const mobileSearch = {
  border: "1px solid",
  borderColor: (theme) => alpha(theme.palette.text.primary, 0.23),
  borderRadius: "10px",
  bgcolor: (theme) => alpha(theme.palette.text.primary, 0.055),
  minHeight: 47,
  "& input::placeholder": { opacity: 0.8 },
  "& input": { fontSize: 16 },
};

export default function AuroraMapHeader({
  children,
  title,
  action,
  id,
  archive,
  expanded = false,
}) {
  const layer = useGlobalStore((state) => state.gameState?.current_map);
  const game = useGlobalStore(
    (state) => state.serverState?.game ?? state.status?.game
  );
  const banner =
    archive === undefined
      ? getMobileMapBanner(layer, game)
      : getMobileMapBanner(archive);
  return (
    <Box
      data-aurora-banner=""
      sx={(theme) => ({
        ...mobileGutters,
        position: "relative",
        isolation: "isolate",
        pt: "calc(10px + env(safe-area-inset-top))",
        flexShrink: 0,
        "--fade": title ? "0px" : "clamp(38px, 8dvh, 68px)",
        "&:not(:has(img:not([hidden])))": { backgroundColor: "#1d2b37" },
        pb: 1,
        background: "linear-gradient(160deg, #18212c, #394757 50%, #1b2532)",
        "&::after": {
          content: '""',
          position: "absolute",
          inset: "0 0 calc(-1 * var(--fade))",
          zIndex: -1,
          background: `linear-gradient(180deg, rgba(6,10,16,.74), rgba(6,10,16,.38) 36%, rgba(6,10,16,.09) 52%, ${alpha(
            theme.palette.background.default,
            0.5
          )} 74%, ${theme.palette.background.default})`,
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
            objectPosition: "center",
            width: "100%",
            height: "calc(100% + var(--fade))",
            objectFit: "cover",
          }}
        />
      )}
      <Box
        sx={{
          color: "#fff",
          textShadow: "0 1px 5px #000",
          minHeight: expanded
            ? "clamp(88px, 17dvh, 148px)"
            : "clamp(64px, 12dvh, 104px)",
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
              fontFamily: "Montserrat,Roboto,sans-serif",
              fontSize: "clamp(24px, 7.95vw, 31px)",
              letterSpacing: "-.035em",
              overflowWrap: "anywhere",
              color: "text.primary",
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
