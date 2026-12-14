import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  Button,
  ButtonBase,
  Drawer,
  IconButton,
  Stack,
  alpha,
} from "@mui/material";
import {
  Block,
  ChatBubbleOutline,
  ChevronRight,
  Close,
  Logout,
  PersonOutline,
  VisibilityOutlined,
  VisibilityOffOutlined,
  WarningAmber,
} from "@mui/icons-material";
import {
  mobileGutters,
  mobilePrimary,
} from "@/components/shared/AuroraMapHeader";
import { ActionButton } from "@/features/player-action/ActionMenu";
import {
  blacklistAction,
  kickAction,
  messageAction,
  punishAction,
  watchAction,
  removeWatchAction,
} from "@/features/player-action/actions";
import PlayerDetailPanel from "./player-detail-panel";
import { formatRoleLabel, formatSquadLabel } from "./player-display-labels";

import PlayerInitials from "@/components/shared/PlayerInitials";

function assignment(player, t) {
  return (
    [
      formatSquadLabel(player.unit_name ?? player.unit),
      formatRoleLabel(t, player.role),
    ]
      .filter((text) => text !== "–")
      .join(" · ") || t(`views.team.${player.team}`, { defaultValue: "–" })
  );
}

export function AuroraPlayerRow({ row, selecting, active, onOpen, children }) {
  const { t } = useTranslation();
  const player = row.original;
  const selected = row.getIsSelected();
  return (
    <Box
      component="li"
      data-player-row="true"
      sx={{
        borderBottom: "1px solid",
        borderColor: (theme) => alpha(theme.palette.text.primary, 0.14),
      }}
    >
      <ButtonBase
        aria-label={t(
          selecting ? "common.selectPlayer" : "views.live.expandPlayer",
          { name: player.name }
        )}
        aria-expanded={selecting ? undefined : active}
        aria-haspopup={selecting ? undefined : "dialog"}
        aria-pressed={selecting ? selected : undefined}
        onClick={() =>
          selecting ? row.toggleSelected() : onOpen(player.player_id)
        }
        sx={(theme) => ({
          display: "flex",
          width: "100%",
          gap: 1.5,
          py: 0.9,
          px: 0.5,
          minHeight: 62,
          textAlign: "left",
          borderRadius: "10px",
          justifyContent: "start",
          "&:focus-visible": {
            outline: `2px solid ${theme.palette.primary.main}`,
          },
          "&:active, &[aria-pressed=true], &[aria-expanded=true]": {
            bgcolor: alpha(theme.palette.primary.main, 0.18),
            boxShadow: `inset 0 0 0 1px ${alpha(
              theme.palette.primary.main,
              0.44
            )}`,
          },
        })}
      >
        <PlayerInitials player={player} selected={selected} />
        <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
          <Stack
            component="span"
            direction="row"
            gap={0.75}
            alignItems="center"
          >
            <Box
              component="span"
              sx={{
                fontSize: 17,
                fontWeight: 650,
                lineHeight: 1.35,
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
              }}
            >
              {player.name}
            </Box>
            {children}
          </Stack>
          <Box
            component="span"
            sx={{
              fontSize: 15,
              display: "block",
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
              color: "text.secondary",
            }}
          >
            {assignment(player, t)}
          </Box>
        </Box>
        <Box component="span" sx={{ fontSize: 15, whiteSpace: "nowrap" }}>
          Lv. {player.level ?? "–"}
        </Box>
        {!selecting && (
          <ChevronRight
            sx={{ mx: -0.5, color: "text.secondary", fontSize: 21 }}
          />
        )}
      </ButtonBase>
    </Box>
  );
}

export default function AuroraPlayerSheet({ player, onClose, onOpenProfile }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const drag = useRef(null);
  const swiped = useRef(false);
  const watched = player.profile?.watchlist?.is_watched;
  const button = {
    fullWidth: true,
    endIcon: <ChevronRight />,
    variant: "text",
    color: "inherit",
    sx: {
      "&&&": { fontWeight: 400 },
      justifyContent: "flex-start",
      minHeight: 47,
      fontSize: 17,
      gap: 0.5,
      px: 1,
      textAlign: "left",
      "& .MuiButton-endIcon": { ml: "auto" },
    },
  };
  const shared = { recipients: player, onBeforeAction: onClose };
  return (
    <Drawer
      open
      anchor="bottom"
      ModalProps={{
        slotProps: { backdrop: { sx: { backgroundColor: "rgba(0,0,0,.32)" } } },
      }}
      onClose={onClose}
      PaperProps={{
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": "mobile-player-sheet-title",
      }}
      sx={(theme) => ({
        zIndex: theme.zIndex.modal,
        "& .MuiDrawer-paper": {
          ...mobileGutters,
          pb: "calc(16px + env(safe-area-inset-bottom))",
          maxHeight: "calc(96dvh - env(safe-area-inset-top))",
          overscrollBehavior: "contain",
          borderRadius: "26px 26px 0 0",
          borderTop: "1px solid",
          borderColor: (theme) => alpha(theme.palette.text.primary, 0.14),
          bgcolor:
            theme.palette.mode === "dark" ? "#19191c" : "background.paper",
        },
        "& .MuiButton-root": {
          minHeight: 46,
          "& .MuiButton-startIcon > svg, & .MuiButton-endIcon > svg": {
            fontSize: 23,
          },
          "&.MuiButton-textError:not(:disabled)": {
            color:
              theme.palette.mode === "dark"
                ? theme.palette.error.light
                : theme.palette.error.dark,
          },
        },
      })}
    >
      <Stack direction="row" sx={{ position: "relative", minHeight: 44 }}>
        <ButtonBase
          aria-label={t("mobileLive.sheetHandle")}
          aria-expanded={expanded}
          sx={{ flex: 1, touchAction: "none", minHeight: 44, cursor: "grab" }}
          onPointerDown={(event) => {
            swiped.current = false;
            drag.current = event.clientY;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onPointerUp={(event) => {
            if (drag.current == null) return;
            const delta = event.clientY - drag.current;
            drag.current = null;
            if (Math.abs(delta) < 36) return;
            swiped.current = true;
            if (delta > 0 && !expanded) onClose();
            else setExpanded(delta < 0);
          }}
          onClick={(event) => {
            if (!swiped.current || !event.detail) setExpanded((open) => !open);
          }}
        >
          <Box
            sx={{
              width: 54,
              height: 5,
              borderRadius: "4px",
              bgcolor: "text.disabled",
            }}
          />
        </ButtonBase>
        <IconButton
          aria-label={t("common.close")}
          onClick={onClose}
          sx={{ position: "absolute", right: -6, width: 44, height: 44 }}
        >
          <Close />
        </IconButton>
      </Stack>
      <Stack
        direction="row"
        alignItems="center"
        gap={2}
        sx={{ px: 1, mb: 2, mt: 0.5 }}
      >
        <PlayerInitials player={player} large selected />
        <Box sx={{ minWidth: 0 }}>
          <Box
            component="h2"
            id="mobile-player-sheet-title"
            sx={{
              fontSize: 24,
              overflowWrap: "anywhere",
              lineHeight: 1.25,
              mb: 0.25,
              mt: 0,
            }}
          >
            {player.name}
          </Box>
          <Box
            sx={{
              fontSize: 15,
              color: "text.secondary",
              overflowWrap: "anywhere",
            }}
          >
            {assignment(player, t)} · Lv. {player.level ?? "–"}
          </Box>
          <Stack
            direction="row"
            alignItems="center"
            gap={1}
            sx={{ fontSize: 15, textTransform: "capitalize" }}
          >
            <Box
              sx={{
                width: 11,
                height: 11,
                borderRadius: "50%",
                bgcolor: "success.main",
              }}
            />
            {t("views.live.online")}
          </Stack>
        </Box>
      </Stack>
      <ActionButton
        {...shared}
        action={messageAction}
        label={t("mobileLive.message")}
        icon={ChatBubbleOutline}
        variant="contained"
        fullWidth
        sx={mobilePrimary}
      />
      <Stack
        divider={
          <Box
            sx={{
              borderBottom: "1px solid",
              borderColor: (theme) => alpha(theme.palette.text.primary, 0.14),
              mx: 1,
            }}
          />
        }
        sx={{ mt: 0.75 }}
      >
        <Button
          {...button}
          startIcon={<PersonOutline />}
          onClick={() => {
            onClose();
            onOpenProfile(player);
          }}
        >
          {t("actions.viewProfile")}
        </Button>
        <ActionButton
          {...shared}
          {...button}
          action={watched ? removeWatchAction : watchAction}
          label={
            watched ? t("actions.removeWatch.name") : t("mobileLive.watch")
          }
          icon={watched ? VisibilityOffOutlined : VisibilityOutlined}
        />
        <ActionButton
          {...shared}
          {...button}
          action={punishAction}
          label={t("mobileLive.punish")}
          icon={WarningAmber}
        />
        <ActionButton
          {...shared}
          {...button}
          action={kickAction}
          color="error"
          label={t("mobileLive.kick")}
          icon={Logout}
        />
        <ActionButton
          {...shared}
          {...button}
          action={blacklistAction}
          color="error"
          label={t("mobileLive.ban")}
          icon={Block}
        />
      </Stack>
      <Button
        color="inherit"
        aria-expanded={expanded}
        sx={{ color: "text.secondary" }}
        onClick={() => setExpanded(!expanded)}
      >
        {t("mobileLive.moreDetails")}
      </Button>
      {expanded && (
        <PlayerDetailPanel
          player={player}
          renderActions={({ secondaryActions }) => (
            <Stack className="player-detail-actions">
              {secondaryActions
                .filter(
                  (item) => item !== watchAction && item !== removeWatchAction
                )
                .map((action) => (
                  <ActionButton
                    {...shared}
                    key={action.name}
                    action={action}
                    fullWidth
                  />
                ))}
            </Stack>
          )}
        />
      )}
    </Drawer>
  );
}
