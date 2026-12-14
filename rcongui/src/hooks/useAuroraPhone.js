import { useMediaQuery, useTheme } from "@mui/material";

export default function useAuroraPhone() {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("md"));
  return compact && theme.frontline?.appearance?.preset === "wardogs";
}
