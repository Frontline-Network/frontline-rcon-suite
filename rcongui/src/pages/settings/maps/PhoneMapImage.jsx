import { Box } from "@mui/material";
import { getMapImageSrc, getMapIconSrc } from "@/utils/map-images.mjs";

// Reserve space in the parent and load full artwork only near the viewport.
// The small map icon is also the fallback for layers without a full image.
export default function PhoneMapImage({ layer, background, sx }) {
  const icon = getMapIconSrc(layer);
  const image = (
    <Box
      component="img"
      src={getMapImageSrc(layer) || icon}
      loading="lazy"
      alt=""
      onError={({ currentTarget }) => {
        if (currentTarget.getAttribute("src") !== icon)
          currentTarget.src = icon;
      }}
      sx={{
        display: "block",
        objectFit: "cover",
        width: "100%",
        height: "100%",
        ...sx,
      }}
    />
  );
  if (!background) return image;
  return (
    <Box
      component="span"
      sx={{
        position: "absolute",
        inset: 0,
        zIndex: -1,
        bgcolor: "#151619",
        "&::after": {
          content: '""',
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg,#0a0b0f24,#0a0b0f22 30%,#05060aef 97%)",
        },
      }}
    >
      {image}
    </Box>
  );
}
