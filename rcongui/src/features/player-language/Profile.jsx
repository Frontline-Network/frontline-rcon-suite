import { playerEditorError } from '@/hooks/player-editor-errors.mjs';
import { playerLanguageLabel, playerMessageActionLabel } from './profile-labels.mjs';
import { useQueryClient } from '@tanstack/react-query';
import { useRevalidator } from 'react-router-dom';
import { usePlayerLanguage, playerLanguageKey } from './usePlayerLanguage';
import LanguageSelect from './LanguageSelect';
import { useEffect, useState } from "react";
import { Alert, Accordion, AccordionSummary, AccordionDetails, Button, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { allowed, write } from "./api";

export default function PlayerLanguageProfile({ playerId }) {
  const { t, i18n } = useTranslation();
  const tr = (key, values) => t("playerLanguages." + key, values);
  const { permissions } = useAuth();
  const canEdit = allowed(permissions, "can_edit_player_account");
  const query = usePlayerLanguage(playerId);
  const profile = query.data;
  const client = useQueryClient();
  const revalidator = useRevalidator();
  const [language, setLanguage] = useState('en');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (profile) setLanguage(profile.language); }, [profile]);
  useEffect(() => setSaved(false), [playerId]);
  const save = async () => {
    setBusy(true); setError(""); setSaved(false);
    try {
      const data = await write("set_player_language", { player_id: playerId, language });
      client.setQueryData(playerLanguageKey(playerId), old => ({ ...old, ...data })); setSaved(true);
      revalidator.revalidate();
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  };
  return <Stack spacing={1.5} data-testid="player-language-profile">
    <Typography component="h3" variant="subtitle1">{tr("playerProfile")}</Typography>
    {(error || query.error) && <Alert severity="error">{playerEditorError(error || query.error, t, error ? 'playerLanguages.saveFailed' : 'playerLanguages.loadFailed')}</Alert>}
    {saved && <Alert severity="success">{tr("saved")}</Alert>}
    {profile && <>
      <Typography variant="body2">{profile.source === 'account' ? t('records.playerDetails.account') : tr(profile.source)}</Typography>
      <LanguageSelect value={language} disabled={!canEdit || busy} onChange={code => { setLanguage(code); setSaved(false); }} />
      {canEdit && <Button variant="outlined" onClick={save} disabled={busy || (language === profile.language && profile.explicit)}>{tr("choose")}</Button>}
      {!!profile.recent_messages?.length && <Accordion disableGutters>
        <AccordionSummary>{tr("audit")}</AccordionSummary>
        <AccordionDetails><Stack spacing={2}>{profile.recent_messages.map((message, index) => <Stack key={index} spacing={0.5}>
          <Typography variant="caption">{playerMessageActionLabel(message.action, t)} · {playerLanguageLabel(message.language, i18n.resolvedLanguage, t)} · {tr(message.outcome)}</Typography>
          <Typography variant="caption">{tr("original")}</Typography><Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.original}</Typography>
          <Typography variant="caption">{tr("delivered")}</Typography><Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.delivered}</Typography>
        </Stack>)}</Stack></AccordionDetails>
      </Accordion>}
    </>}
  </Stack>;
}
