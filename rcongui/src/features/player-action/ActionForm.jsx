import {
  formatRoleLabel,
  formatSquadLabel,
} from "@/pages/views/live/player-display-labels";
import useAuroraPhone from "@/hooks/useAuroraPhone";
import { Alert, Box, Button, Stack } from "@mui/material";
import { useForm } from "react-hook-form";
import PlayerInitials from "@/components/shared/PlayerInitials";
import { BadgeList } from "./BadgeList";
import { useQueryClient } from "@tanstack/react-query";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import PlayerSearchField from "@/components/form/custom/PlayerSearchField";
import { executeQueued } from "./executionQueue.mjs";

const ACTION_STATUS = {
  default: "default",
  pending: "warning",
  error: "error",
  success: "success",
};
const LanguagePreview = lazy(() =>
  import("@/features/player-language/ActionPreview")
);

const initRecipients = (recipients) =>
  recipients.map((recipient) => {
    if ("profile" in recipient) {
      recipient.name = recipient?.name ?? recipient?.profile.names[0]?.name;
    } else {
      recipient.name = recipient?.name ?? recipient?.names[0]?.name;
    }
    const label = recipient.name;
    return {
      recipient: recipient,
      status: recipient?.status ?? ACTION_STATUS.default,
      label,
    };
  });

export const ActionForm = ({
  state: actionState,
  targetDescription,
  actionHandlers,
  locked = false,
  onRecipientCountChange,
  onTranslationChange,
}) => {
  const { t } = useTranslation();
  const phone = useAuroraPhone();
  const {
    handleSubmit,
    formState: { errors },
    ...formProps
  } = useForm({
    // to make the text inputs detect any change when calling
    // setValue from the react-hook-form
    defaultValues: {
      message: "",
      reason: "",
    },
  });
  const { recipients, action, params } = actionState;
  const { submitRef, setLoading, setError, setSuccess } = actionHandlers;
  const [recipientStates, setRecipientStates] = useState(
    initRecipients(recipients)
  );
  const queryClient = useQueryClient();
  const sending = useRef(false);
  const [translation, setTranslation] = useState(null);
  const draftMessage = formProps.watch("message");
  const singleRecipient =
    recipientStates.length === 1 ? recipientStates[0].recipient : null;
  const playerId =
    singleRecipient?.player_id ?? singleRecipient?.profile?.player_id;
  const isMessage = action.safety?.command === "message_player";
  const singleMessage = isMessage && !!playerId;
  const current =
    singleMessage &&
    translation?.playerId === playerId &&
    translation.source === draftMessage;
  const ready =
    current && translation.status === "ready" && !!translation.text.trim();
  const mode = !translation ? null : ready ? "ready" : "blocked";

  useEffect(() => {
    onTranslationChange?.(mode);
    return () => onTranslationChange?.(null);
  }, [mode, onTranslationChange]);

  useEffect(() => {
    if (translation && !current && translation.status !== "stale") {
      setTranslation({ status: "stale" });
    }
  }, [translation, current]);

  useEffect(() => {
    setRecipientStates(initRecipients(recipients));
  }, [recipients]);

  useEffect(() => {
    onRecipientCountChange?.(recipientStates.length);
  }, [onRecipientCountChange, recipientStates.length]);

  const onSubmit = useCallback(
    async (data) => {
      // Also guard implicit form submits and clicks in the same render.
      if (sending.current || !recipientStates.length || mode === "blocked")
        return;
      if (translation && data.message !== translation.source) return;
      sending.current = true;
      const getPlayerId = (recipient) =>
        recipient.player_id ?? recipient?.profile?.player_id;
      let allSuccess = true;
      setError(null);
      setSuccess(false);
      setLoading(true);
      // get list of all selected players and ids
      const steamIds = recipientStates.map(({ recipient }) =>
        getPlayerId(recipient)
      );
      const players = recipientStates.map(({ recipient }) => recipient.name);
      // map each to a request payload
      const payloads = [];
      for (let i = 0; i < players.length; i++) {
        payloads.push({
          player_name: players[i],
          player_id: steamIds[i],
          ...data,
          ...params,
          ...(translation && {
            message: translation.text,
            reviewed_translation: true,
          }),
        });
      }
      // Validate a reviewed group once, before any member is switched. The
      // final confirmation may be much later than opening the action dialog.
      try {
        await action.preflight?.(payloads);
      } catch (error) {
        setError(error);
        sending.current = false;
        setLoading(false);
        return;
      }
      // Update UI to signalize pending state
      setRecipientStates((prevState) =>
        prevState.map((state) => ({
          ...state,
          status: ACTION_STATUS.pending,
        }))
      );
      // Large message selections must not hit the game server all at once.
      // Actions without queue settings keep their existing parallel behavior.
      // A timeout may already have delivered the reviewed text. Never replay it.
      const responses = action.execution
        ? await executeQueued(
            payloads,
            action.execute,
            singleMessage
              ? { ...action.execution, maxAttempts: 1 }
              : action.execution
          )
        : await Promise.allSettled(
            payloads.map((payload) => action.execute(payload))
          );
      // create a map of players' ids and their statuses
      const idsToStatus = recipientStates.reduce(
        (obj, { recipient, status }) => {
          obj[getPlayerId(recipient)] = status;
          return obj;
        },
        {}
      );
      // determine statuses based on the response's return value
      for (const response of responses) {
        let result, player_id;
        // if fulfilled it also contains Response object as 'value` param
        if (response.status === "fulfilled" && response.value.ok) {
          result = await response.value.json().catch(() => null);
          player_id = result?.arguments?.player_id;
          if (
            result &&
            !result.failed &&
            (!singleMessage || (player_id === steamIds[0] && result.result))
          ) {
            idsToStatus[player_id] = ACTION_STATUS.success;
            // invalidate the player profile query
            queryClient.invalidateQueries({
              queryKey: ["player", "profile", player_id],
            });
          } else {
            allSuccess = false;
            idsToStatus[player_id] = ACTION_STATUS.error;
            if (singleMessage)
              setError({
                clientMessageKey: "playerLanguages.draft.unconfirmed",
              });
          }
          // otherwise it contains the error object as 'reason' param
        } else {
          allSuccess = false;
          // Change this if you want to obtain the message from the server
          // response.value = Response object
          setError(
            singleMessage
              ? { clientMessageKey: "playerLanguages.draft.unconfirmed" }
              : response.reason
          );
        }
      }
      // update UI
      setRecipientStates((prevStatePlayers) => {
        return prevStatePlayers.map((state) => {
          const { recipient } = state;
          let nextStatus =
            idsToStatus[getPlayerId(recipient)] !== ACTION_STATUS.success
              ? ACTION_STATUS.error
              : idsToStatus[getPlayerId(recipient)];

          return {
            ...state,
            status: nextStatus,
          };
        });
      });

      if (allSuccess) {
        setSuccess(true);
        setLoading(false);
      } else {
        sending.current = false;
        setLoading(false);
      }
    },
    [
      mode,
      singleMessage,
      translation,
      action,
      params,
      queryClient,
      recipientStates,
      setError,
      setLoading,
      setSuccess,
    ]
  );

  const handleDeleteRecipient = (player) => {
    setRecipientStates((prev) =>
      prev.filter((label) => label.recipient.player_id !== player.player_id)
    );
  };

  const handleAddRecipient = (player) => {
    if (
      !recipientStates.some(
        (label) => label.recipient.player_id === player.player_id
      )
    ) {
      setRecipientStates((prev) => {
        return [...prev, ...initRecipients([player])];
      });
    }
  };

  const ActionFields = action.component;
  const draftReason = formProps.watch("reason");
  const assignment =
    phone &&
    singleRecipient &&
    action.safety?.command === "kick" &&
    [
      (singleRecipient.unit_name || singleRecipient.unit) &&
        formatSquadLabel(singleRecipient.unit_name || singleRecipient.unit),
      singleRecipient.role && formatRoleLabel(t, singleRecipient.role),
      singleRecipient.level != null && `Lv. ${singleRecipient.level}`,
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <Stack spacing={1}>
      {targetDescription && singleRecipient ? (
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ pb: 1 }}>
          <PlayerInitials large player={singleRecipient} />
          <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
            <Box sx={{ fontWeight: 700, fontSize: 18 }}>
              {singleRecipient.name}
            </Box>
            <Box
              id="player-action-dialog-description"
              sx={{ fontSize: 14, color: "text.secondary" }}
            >
              {assignment || targetDescription}
            </Box>
          </Box>
        </Stack>
      ) : (
        <Box
          component="fieldset"
          disabled={locked}
          sx={{ border: 0, m: 0, minWidth: 0, p: 0 }}
        >
          <BadgeList
            recipients={recipientStates}
            onDelete={handleDeleteRecipient}
          />
          {recipients.length === 0 && (
            <PlayerSearchField onSelect={handleAddRecipient} />
          )}
        </Box>
      )}
      {/* Only the explicit dialog confirmation may execute a player action. */}
      <form onSubmit={(event) => event.preventDefault()}>
        <Box
          component="fieldset"
          disabled={locked}
          sx={{ border: 0, m: 0, minWidth: 0, p: 0 }}
        >
          <ActionFields
            recipientName={singleRecipient?.name}
            errors={errors}
            {...formProps}
            {...actionState}
            {...(isMessage && {
              playerId,
              draftMessage,
              translation,
              setTranslation,
              locked,
            })}
          />
          {phone && singleRecipient && action.safety?.command === "kick" && (
            <Alert
              severity="info"
              sx={{
                mt: 1.5,
                mb: draftReason ? 1.5 : 0,
                overflowWrap: "anywhere",
                borderRadius: "12px !important",
              }}
            >
              {t("mobileLive.kickNotice", { name: singleRecipient.name })}
            </Alert>
          )}
          {!isMessage && singleRecipient && (draftReason || draftMessage) && (
            <Suspense fallback={null}>
              <LanguagePreview
                playerId={
                  singleRecipient.player_id ??
                  singleRecipient.profile?.player_id
                }
                text={draftReason || draftMessage}
                category={draftReason ? "REASON" : "MESSAGE"}
              />
            </Suspense>
          )}
        </Box>
        <Button
          ref={submitRef}
          type="button"
          onClick={handleSubmit(onSubmit)}
          sx={{ display: submitRef && "none" }}
          disabled={mode === "blocked" || recipientStates.length === 0}
        >
          {t("common.submit")}
        </Button>
      </form>
    </Stack>
  );
};
