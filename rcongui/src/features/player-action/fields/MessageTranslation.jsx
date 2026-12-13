import { Alert, Button, Stack, TextField, Typography } from "@mui/material";
import TranslateIcon from "@mui/icons-material/Translate";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { read, write } from "@/features/player-language/api";
import LanguageSelect from "@/features/player-language/LanguageSelect";
import ActionPreview from "@/features/player-language/ActionPreview";

export default function MessageTranslation({
  playerId,
  source,
  draft,
  setDraft,
  locked,
  template,
}) {
  const { t } = useTranslation();
  const tr = (key) => t("playerLanguages.draft." + key);
  const [language, setLanguage] = useState(null);
  const feedback = useRef(null);
  const pending = draft?.status === "pending";
  const current = draft?.playerId === playerId && draft?.source === source;
  const tooLong = [...(source || "")].length > 500;

  useEffect(() => {
    if (!playerId) return;
    let active = true;
    read("get_player_translation_options", { player_id: playerId })
      .then((options) => {
        if (active && options?.enabled === true) setLanguage(options.language || "en");
      })
      .catch(() => setLanguage(null));
    return () => {
      active = false;
    };
  }, [playerId]);

  useEffect(() => {
    if (draft?.status === "ready" || draft?.status === "error") {
      feedback.current?.scrollIntoView({ block: "nearest" });
    }
  }, [draft?.status]);

  const translate = async () => {
    if (pending || locked || !language || template || tooLong || !source?.trim()) return;
    const request = { playerId, source, language, status: "pending" };
    setDraft(request);
    // Compare the actual request object, even if the operator edits a draft
    // and later restores the same text while an earlier request is in flight.
    const finish = (result) =>
      setDraft((old) => (old === request ? { ...request, ...result } : old));
    try {
      const result = await write("translate_player_message", { text: source, language });
      if (
        typeof result?.text !== "string" ||
        !result.text.trim() ||
        [...result.text].length > 1000
      ) {
        throw new Error();
      }
      finish({ status: "ready", text: result.text });
    } catch (error) {
      const code = ["limit", "template"].includes(error.message) ? error.message : "failed";
      finish({ status: "error", code });
    }
  };

  // The legacy template endpoint audits its arguments. Never stream a
  // free-text work in progress into that endpoint as the operator types.
  if (template && !draft)
    return <ActionPreview playerId={playerId} text={source} category="MESSAGE" />;
  if (!language && !draft) return null;
  return (
    <Stack spacing={1.5}>
      {language && !template && (
        <>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems="stretch">
            <Stack
              sx={{ flex: 1, minWidth: 0 }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
            >
              <LanguageSelect
                value={language}
                disabled={locked || pending}
                label={tr("target")}
                onChange={(code) => {
                  if (draft && code !== language) setDraft({ status: "stale" });
                  setLanguage(code);
                }}
              />
            </Stack>
            <Button
              type="button"
              variant="outlined"
              startIcon={<TranslateIcon />}
              onClick={translate}
              disabled={locked || pending || !source?.trim() || tooLong}
            >
              {pending ? tr("pending") : tr("translate")}
            </Button>
          </Stack>
          <Typography variant="caption" color={tooLong ? "error" : "text.secondary"}>
            {tooLong ? tr("tooLong") : tr("privacy")}
          </Typography>
        </>
      )}
      {draft && !current && <Alert severity="warning">{tr("stale")}</Alert>}
      {current && draft?.status === "error" && (
        <Alert ref={feedback} severity="warning">
          {tr(draft.code)}
        </Alert>
      )}
      {current && draft?.status === "ready" && (
        <TextField
          ref={feedback}
          fullWidth
          multiline
          minRows={3}
          label={t("playerLanguages.translation")}
          value={draft.text}
          disabled={locked}
          error={!draft.text.trim()}
          onChange={(event) => setDraft({ ...draft, text: event.target.value })}
        />
      )}
      {draft && (
        <Button type="button" disabled={locked} onClick={() => setDraft(null)}>
          {tr("original")}
        </Button>
      )}
    </Stack>
  );
}
