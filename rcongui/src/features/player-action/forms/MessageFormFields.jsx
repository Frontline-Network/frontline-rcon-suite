import { lazy, Suspense } from "react";
import { Stack } from "@mui/material";
import { MessageField } from "../fields/MessageField";

const MessageTranslation = lazy(() => import("../fields/MessageTranslation"));

export const MessageFormFields = ({
  playerId,
  draftMessage,
  translation,
  setTranslation,
  locked,
  ...props
}) => (
  <Stack spacing={1.5}>
    <MessageField
      {...props}
      original={!!translation}
      reviewing={translation?.status === "ready"}
      onTemplate={() => setTranslation(null)}
    >
      {(templates) =>
        (playerId || translation) && (
          <Suspense fallback={null}>
            <MessageTranslation
              key={playerId}
              playerId={playerId}
              source={draftMessage}
              template={templates.some((item) => item.content === draftMessage)}
              draft={translation}
              setDraft={setTranslation}
              locked={locked}
            />
          </Suspense>
        )
      }
    </MessageField>
  </Stack>
);
