import PhoneMapImage from "../../PhoneMapImage";
import { useState } from "react";
import { ButtonBase } from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { phonePanel } from "@/components/shared/PhoneControls";
import {
  Box,
  Chip,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import CloseIcon from "@mui/icons-material/Close";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslation } from "react-i18next";
import { getMapEnvironmentLabel, getMapModeLabel } from "@/utils/mapLabels";
import {
  getMapLayerImageSrc,
  unifiedGamemodeName,
} from "../../objectives/helpers";

function SortableRotationItem({
  item,
  index,
  total,
  onMove,
  onRemove,
  isNext,
  removeTooltip,
}) {
  const { t } = useTranslation();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.selectionId });
  const phone = useAuroraPhone();
  const [expanded, setExpanded] = useState(false);
  const mode = unifiedGamemodeName(item.game_mode);
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
    opacity: isDragging ? 0.75 : 1,
  };

  return (
    <Box
      ref={setNodeRef}
      style={style}
      component="article"
      sx={{
        display: "grid",
        gridTemplateColumns: {
          xs: "34px 66px minmax(0, 1fr) auto",
          sm: "42px 78px minmax(0, 1fr) auto",
        },
        minHeight: 72,
        alignItems: "stretch",
        borderBottom: "1px solid",
        borderColor: "divider",
        bgcolor: isNext ? "action.selected" : "transparent",
        boxShadow: isDragging ? 6 : 0,
        ...(phone && {
          ...phonePanel,
          "&&": { borderColor: isNext ? "primary.main" : "divider" },
          gridTemplateColumns:
            total > 1 ? "minmax(0,1fr) 44px" : "minmax(0,1fr)",
          p: 1.25,
          mb: 1.5,
          gap: 1,
          alignItems: "center",
          "& > .drag-handle": {
            gridColumn: 2,
            gridRow: 1,
            border: 0,
            minHeight: 56,
          },
          "& .MuiTypography-body2": {
            fontSize: 17,
            fontWeight: 700,
            whiteSpace: "normal",
          },
          "& .MuiTypography-caption": { whiteSpace: "normal" },
          "& .MuiTypography-overline": {
            color: "primary.main",
            fontWeight: 700,
          },
        }),
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      {(!phone || total > 1) && (
        <Tooltip title={t("maps.rotationWorkbench.dragHint")}>
          <IconButton
            className="drag-handle"
            {...attributes}
            {...listeners}
            aria-label={t("maps.rotationWorkbench.moveMap", {
              map: item.map.pretty_name,
            })}
            sx={{
              borderRight: "1px solid",
              borderColor: "divider",
              cursor: isDragging ? "grabbing" : "grab",
              touchAction: "none",
            }}
          >
            <DragIndicatorIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      )}

      {phone ? (
        <ButtonBase
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          sx={{
            textAlign: "left",
            gap: 1.25,
            minWidth: 0,
            gridColumn: 1,
            gridRow: 1,
          }}
        >
          <Box sx={{ position: "relative", flexShrink: 0 }}>
            <PhoneMapImage
              layer={item}
              sx={{
                display: "block",
                width: "clamp(64px,21vw,96px)",
                height: 62,
                borderRadius: "10px",
                objectFit: "cover",
              }}
            />
            <Box
              component="span"
              sx={{
                position: "absolute",
                left: -6,
                bottom: -3,
                display: "grid",
                placeItems: "center",
                fontSize: 14,
                fontWeight: 700,
                width: 25,
                height: 25,
                bgcolor: "background.paper",
                color: "primary.main",
                border: "1px solid",
                borderRadius: "50%",
              }}
            >
              {index + 1}
            </Box>
          </Box>
          <Box sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
            <Box sx={{ fontSize: 17, fontWeight: 700 }}>
              {item.map.pretty_name}
            </Box>
            <Box color="text.secondary" sx={{ fontSize: 14 }}>
              {getMapModeLabel(t, mode)}
              {mode === "offensive" && item.attackers
                ? " (" + item.attackers + ")"
                : ""}{" "}
              · {getMapEnvironmentLabel(t, item.environment)}
            </Box>
            {isNext && (
              <Box sx={{ color: "primary.main", fontSize: 13 }}>
                {t("maps.next")}
              </Box>
            )}
          </Box>
          <MoreVertIcon
            sx={{
              color: expanded ? "primary.main" : "text.secondary",
              mx: 0.5,
            }}
          />
        </ButtonBase>
      ) : (
        <>
          <Box
            component="img"
            src={getMapLayerImageSrc(item)}
            alt=""
            sx={{
              width: "100%",
              height: "100%",
              minHeight: 72,
              objectFit: "cover",
            }}
          />

          <Stack justifyContent="center" sx={{ px: 1.5, minWidth: 0 }}>
            <Stack
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{ minWidth: 0 }}
            >
              <Typography variant="overline" color="text.secondary">
                {String(index + 1).padStart(2, "0")}
              </Typography>
              <Typography variant="body2" fontWeight={850} noWrap>
                {item.map.pretty_name}
              </Typography>
              {isNext && (
                <Chip
                  size="small"
                  color="secondary"
                  label={t("maps.next")}
                  sx={{ height: 22 }}
                />
              )}
            </Stack>
            <Typography variant="caption" color="text.secondary" noWrap>
              {getMapModeLabel(t, mode)}
              {mode === "offensive" && item.attackers
                ? ` (${item.attackers})`
                : ""}{" "}
              · {getMapEnvironmentLabel(t, item.environment)}
            </Typography>
          </Stack>
        </>
      )}
      <Box
        sx={{
          display: phone ? (expanded ? "block" : "none") : "contents",
          gridColumn: "1/-1",
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          sx={{
            px: 0.5,
            ...(phone && {
              justifyContent: "space-between",
              "& .MuiIconButton-root": {
                minWidth: 52,
                minHeight: 46,
                borderRadius: 2,
                bgcolor: "action.hover",
              },
              borderTop: "1px solid",
              pt: 0.75,
            }),
            borderLeft: phone ? 0 : "1px solid",
            borderColor: "divider",
          }}
        >
          <Tooltip title={t("maps.rotationWorkbench.moveUp")}>
            <span>
              <IconButton
                size="small"
                disabled={index === 0}
                onClick={() => onMove(index, index - 1)}
                aria-label={t("maps.rotationWorkbench.moveUpNamed", {
                  map: item.map.pretty_name,
                })}
              >
                <ArrowUpwardIcon fontSize="small" />
                {phone && <Box sx={{ fontSize: 13, ml: 0.5 }}>−1</Box>}
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={t("maps.rotationWorkbench.moveDown")}>
            <span>
              <IconButton
                size="small"
                disabled={index === total - 1}
                onClick={() => onMove(index, index + 1)}
                aria-label={t("maps.rotationWorkbench.moveDownNamed", {
                  map: item.map.pretty_name,
                })}
              >
                <ArrowDownwardIcon fontSize="small" />
                {phone && <Box sx={{ fontSize: 13, ml: 0.5 }}>+1</Box>}
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={removeTooltip || t("maps.removeFromRotation")}>
            <IconButton
              size="small"
              onClick={() => onRemove(item)}
              color="error"
              aria-label={removeTooltip || t("maps.removeFromRotation")}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>
    </Box>
  );
}

export default SortableRotationItem;
