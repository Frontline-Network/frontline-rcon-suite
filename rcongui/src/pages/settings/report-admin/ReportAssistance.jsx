import { useEffect, useState } from "react";
import {
  Alert,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
  Chip,
  AlertTitle,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { canUse } from "@/pages/views/live-map/api";
import { fetchWithCsrf } from "@/utils/fetchUtils";
import { suggestedForumTags } from "./forum-tags.mjs";
import ConfigFormSection from "@/pages/settings/config-form/ConfigFormSection";
import {
  setupCopy,
  forumFields,
  activationFields,
  pickFields,
  hasProfileContent,
  isProfileApproved,
} from "./setup-copy.mjs";

const copies = {
  de: {
    title: "Spielerassistenz und Fallakten",
    source: "Serverregeln und öffentliche Hilfe",
    draft: "Regelentwurf erstellen",
    approve: "Geprüften Entwurf freigeben",
    approved: "Freigegeben von",
    save: "Einstellungen speichern",
    enabled: "Spielerassistenz einschalten",
    forum: "Fallakten im privaten Forum",
    forumId: "Forum auswählen",
    chooseForum: "Bitte ein Forum auswählen",
    refreshForums: "Foren neu laden",
    forumHelp:
      "Wähle ein privates Admin-Forum. Datenschutz und Bot-Rechte werden vor dem Aktivieren geprüft. Die Ausgabe beginnt mit neuen Reports.",
    noForums:
      "Noch kein Forum gefunden. Lege in Discord ein privates Forum für deine Admins an und lade die Liste neu.",
    privateOnly: "Nur private Admin-Foren sind geeignet",
    tagsHelp:
      "Passende vorhandene Filter-Tags werden vorgeschlagen. Falls dein Forum einen Tag verlangt, wähle einen Standard-Tag aus.",
    defaultTag: "Standard-Tag",
    noTag: "Kein Tag",
    forumSave: "Forum-Einstellungen speichern",
    shadow: "Vorschau: Entscheidungen durch Admins",
    active: "Aktiv: freigegebene Abläufe ausführen",
    mode: "Betrieb",
    actions: "Neue Regelmaßnahmen erlauben",
    public: "Öffentliche Hilfe",
    internal: "Interne Regeln",
    question: "Frage",
    answer: "Antwort",
    evidence: "Beleg aus den Serverregeln",
    titleRule: "Regel",
    instruction: "Interne Prüfanweisung",
    notice: "Öffentlicher Hinweis an den Spieler",
    manual: "Manuelle Beurteilung",
    exactChat: "Exakte Chatnachricht",
    exactName: "Exakter Spielername",
    check: "Prüfverfahren",
    match: "Genauer Vergleichstext",
    warn: "Hinweis senden",
    kick: "Kick nach neuem belegtem Verstoß",
    info: "Entwürfe wirken erst nach deiner Freigabe. Banns bleiben manuell. Eine ausbleibende Spielerantwort oder ein abgelaufener Timer löst keine Maßnahme aus.",
    remove: "Eintrag entfernen",
    category: "Kategorie",
    categories: [
      "Sprachkommunikation",
      "Teamkills",
      "Cheat-Verdacht",
      "Chat",
      "Spielername",
      "Andere",
    ],
    states: [
      "Bot prüft",
      "Spielerantwort ausstehend",
      "Admin nötig",
      "In Bearbeitung",
      "Abgeschlossen",
    ],
    saved: "Gespeichert",
    loading: "Lädt …",
    review:
      "Öffentliche Antworten, interne Regeln und Quellen prüfen und bei Bedarf bearbeiten. Änderungen brauchen eine neue Freigabe.",
    tag: "Filter-Tag",
    filters: "Filter-Tags einrichten (optional)",
    high: "Priorisierte Admin-Prüfung",
    normal: "Normale Priorität",
    open: "Offene Vorgänge",
  },
  en: {
    title: "Player assistance and case files",
    source: "Server rules and public help",
    draft: "Create rule draft",
    approve: "Approve reviewed draft",
    approved: "Approved by",
    save: "Save settings",
    enabled: "Enable player assistance",
    forum: "Case files in private forum",
    forumId: "Choose forum",
    chooseForum: "Select a forum",
    refreshForums: "Reload forums",
    forumHelp:
      "Choose a private admin forum. Privacy and bot permissions are checked before enabling it. New reports will use this destination.",
    noForums:
      "No forums found yet. Create a private forum for your admins in Discord, then reload the list.",
    privateOnly: "A private admin forum is required",
    tagsHelp:
      "Matching existing filter tags are suggested. If your forum requires a tag, choose a default tag.",
    defaultTag: "Default tag",
    noTag: "No tag",
    forumSave: "Save forum settings",
    shadow: "Preview: admins decide",
    active: "Active: execute approved workflows",
    mode: "Mode",
    actions: "Allow new rule actions",
    public: "Public help",
    internal: "Internal rules",
    question: "Question",
    answer: "Answer",
    evidence: "Supporting server rule excerpt",
    titleRule: "Rule",
    instruction: "Internal review instructions",
    notice: "Public player notice",
    manual: "Manual review",
    exactChat: "Exact chat message",
    exactName: "Exact player name",
    check: "Verification",
    match: "Exact matching text",
    warn: "Send notice",
    kick: "Kick after a newly verified violation",
    info: "Drafts only take effect after your approval. Bans remain manual. A missing reply or an expired timer never authorizes an action.",
    remove: "Remove entry",
    category: "Category",
    categories: [
      "Voice communication",
      "Teamkills",
      "Suspected cheating",
      "Chat",
      "Player name",
      "Other",
    ],
    states: [
      "Bot checking",
      "Waiting for player",
      "Admin needed",
      "In progress",
      "Closed",
    ],
    saved: "Saved",
    loading: "Loading …",
    review:
      "Review and edit public answers, internal rules and their sources. Changes require new approval.",
    tag: "Filter tag",
    filters: "Set up filter tags (optional)",
    high: "Prioritized admin review",
    normal: "Normal priority",
    open: "Open cases",
  },
  fr: {
    title: "Assistance aux joueurs et dossiers",
    source: "Règles du serveur et aide publique",
    draft: "Créer un projet de règles",
    approve: "Approuver le projet vérifié",
    approved: "Approuvé par",
    save: "Enregistrer",
    enabled: "Activer l’assistance",
    forum: "Dossiers dans un forum privé",
    forumId: "Choisir le forum",
    chooseForum: "Sélectionner un forum",
    refreshForums: "Actualiser les forums",
    forumHelp:
      "Choisissez un forum privé pour les admins. Les accès et les permissions du bot sont vérifiés avant l’activation. Les nouveaux signalements utiliseront ce forum.",
    noForums:
      "Aucun forum trouvé. Créez un forum privé pour vos admins dans Discord, puis actualisez la liste.",
    privateOnly: "Un forum privé pour les admins est requis",
    tagsHelp:
      "Les tags de filtre existants correspondants sont proposés. Si votre forum exige un tag, choisissez un tag par défaut.",
    defaultTag: "Tag par défaut",
    noTag: "Aucun tag",
    forumSave: "Enregistrer le forum",
    shadow: "Aperçu : les admins décident",
    active: "Actif : exécuter les procédures approuvées",
    mode: "Mode",
    actions: "Autoriser les nouvelles mesures",
    public: "Aide publique",
    internal: "Règles internes",
    question: "Question",
    answer: "Réponse",
    evidence: "Extrait justificatif des règles",
    titleRule: "Règle",
    instruction: "Instructions internes de vérification",
    notice: "Message public au joueur",
    manual: "Vérification manuelle",
    exactChat: "Message de chat exact",
    exactName: "Nom de joueur exact",
    check: "Vérification",
    match: "Texte exact à comparer",
    warn: "Envoyer un rappel",
    kick: "Expulser après une nouvelle infraction vérifiée",
    info: "Les projets nécessitent votre approbation. Les bannissements restent manuels. Une absence de réponse ou un délai expiré ne déclenche aucune mesure.",
    remove: "Supprimer l’entrée",
    category: "Catégorie",
    categories: [
      "Communication vocale",
      "Teamkills",
      "Soupçon de triche",
      "Chat",
      "Nom du joueur",
      "Autres",
    ],
    states: [
      "Vérification du bot",
      "Réponse du joueur attendue",
      "Admin requis",
      "En cours",
      "Terminé",
    ],
    saved: "Enregistré",
    loading: "Chargement …",
    review:
      "Vérifiez les réponses publiques, les règles internes et leurs sources. Les modifications nécessitent une nouvelle approbation.",
    tag: "Tag de filtre",
    filters: "Configurer les tags de filtre (facultatif)",
    high: "Vérification admin prioritaire",
    normal: "Priorité normale",
    open: "Dossiers ouverts",
  },
};

async function request(path, method = "GET", body) {
  const response = await fetchWithCsrf(`/api/discord/v1/assistance/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok || data.failed)
    throw new Error(data.error || `HTTP ${response.status}`);
  return data.result;
}

export default function ReportAssistance({
  forums = [],
  onReloadForums,
  section = "all",
}) {
  const { permissions } = useAuth();
  const { i18n } = useTranslation();
  const c =
    copies[(i18n.resolvedLanguage || i18n.language || "en").split("-")[0]] ||
    copies.en;
  const u =
    setupCopy[(i18n.resolvedLanguage || i18n.language || "en").split("-")[0]] ||
    setupCopy.en;
  const allowed = canUse(permissions, "can_manage_discord_report_bot");
  const [settings, setSettings] = useState(null);
  const [profile, setProfile] = useState(null);
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(null);
  const [savedForum, setSavedForum] = useState(null);
  const [savedActivation, setSavedActivation] = useState(null);
  const [canActions, setCanActions] = useState(false);
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    request("config")
      .then((data) => {
        if (!active) return;
        setSettings(data.config);
        setProfile(data.config.profile);
        setSavedForum(pickFields(data.config, forumFields));
        setSavedActivation(pickFields(data.config, activationFields));
        setCanActions(data.can_enable_actions);
        setCounts(data.open_states || {});
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [allowed]);
  async function run(action, successMessage = "") {
    setBusy(true);
    setError("");
    setSaved(null);
    try {
      await action();
      setSaved(successMessage ? { section, message: successMessage } : null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const updateEntry = (group, index, field, value) =>
    setProfile((p) => ({
      ...p,
      [group]: p[group].map((entry, i) =>
        i === index ? { ...entry, [field]: value } : entry
      ),
    }));
  const hasContent = hasProfileContent(profile);
  const approved = isProfileApproved(profile, settings);
  const forumDirty =
    settings &&
    JSON.stringify(pickFields(settings, forumFields)) !==
      JSON.stringify(savedForum);
  const activationDirty =
    settings &&
    JSON.stringify(pickFields(settings, activationFields)) !==
      JSON.stringify(savedActivation);
  const mergeSaved = (next, fields) =>
    setSettings((current) => ({ ...current, ...pickFields(next, fields) }));
  const selectedForum = forums.find((forum) => forum.id === settings?.forum_id);
  const availableTags = selectedForum?.available_tags || [];
  if (!allowed) return null;
  return (
    <Box
      component="section"
      aria-label={c.title}
      sx={{ maxWidth: 1040, mx: "auto", width: "100%" }}
    >
      <Stack
        component="fieldset"
        disabled={busy}
        spacing={2}
        sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}
      >
        {error && <Alert severity="error">{error}</Alert>}
        {saved?.section === section && (
          <Alert severity="success">{saved.message}</Alert>
        )}
        {!settings ? (
          <Typography>{c.loading}</Typography>
        ) : (
          <>
            <Box
              role="tabpanel"
              id="report-panel-forum"
              aria-labelledby="report-tab-forum"
              hidden={section !== "all" && section !== "forum"}
            >
              <ConfigFormSection
                id="report-forum-settings"
                title={u.forum}
                description={u.forumHelp}
                status={
                  forumDirty
                    ? u.unsaved
                    : savedForum?.forum_enabled
                    ? u.on
                    : u.off
                }
                statusColor={
                  !forumDirty && savedForum?.forum_enabled
                    ? "success"
                    : "default"
                }
              >
                <Stack spacing={2.5}>
                  <Typography variant="body2" color="text.secondary">
                    {c.forumHelp}
                  </Typography>
                  <TextField
                    select
                    label={c.forumId}
                    value={settings.forum_id}
                    onChange={(event) => {
                      const forum = forums.find(
                        (forum) => forum.id === event.target.value
                      );
                      setSettings({
                        ...settings,
                        forum_id: event.target.value,
                        forum_tags: suggestedForumTags(forum?.available_tags),
                      });
                    }}
                  >
                    <MenuItem value="">{c.chooseForum}</MenuItem>
                    {settings.forum_id && !selectedForum && (
                      <MenuItem value={settings.forum_id}>
                        {c.chooseForum}
                      </MenuItem>
                    )}
                    {forums.map((forum) => (
                      <MenuItem
                        key={forum.id}
                        value={forum.id}
                        disabled={!forum.private}
                      >
                        {forum.name}
                        {!forum.private ? ` · ${c.privateOnly}` : ""}
                      </MenuItem>
                    ))}
                  </TextField>
                  {onReloadForums && (
                    <Button
                      sx={{ alignSelf: "flex-start" }}
                      onClick={() => run(onReloadForums)}
                    >
                      {c.refreshForums}
                    </Button>
                  )}
                  {!forums.length && (
                    <Alert severity="info">{c.noForums}</Alert>
                  )}
                  <FormControlLabel
                    label={c.forum}
                    control={
                      <Switch
                        disabled={
                          busy ||
                          (!settings.forum_id && !settings.forum_enabled)
                        }
                        checked={settings.forum_enabled}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            forum_enabled: e.target.checked,
                          })
                        }
                      />
                    }
                  />
                  {settings.forum_enabled && (
                    <>
                      <Typography variant="body2">{c.tagsHelp}</Typography>
                      {availableTags.length > 0 && (
                        <TextField
                          select
                          label={c.defaultTag}
                          required={selectedForum?.requires_tag}
                          value={settings.forum_tags.default || ""}
                          onChange={(event) => {
                            const tags = { ...settings.forum_tags };
                            if (event.target.value)
                              tags.default = event.target.value;
                            else delete tags.default;
                            setSettings({ ...settings, forum_tags: tags });
                          }}
                        >
                          <MenuItem value="">{c.noTag}</MenuItem>
                          {availableTags.map((tag) => (
                            <MenuItem key={tag.id} value={tag.id}>
                              {tag.name}
                            </MenuItem>
                          ))}
                        </TextField>
                      )}
                      {availableTags.length > 0 && (
                        <Accordion>
                          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                            <Typography>{c.filters}</Typography>
                          </AccordionSummary>
                          <AccordionDetails>
                            <Stack spacing={2}>
                              {[
                                ...[
                                  "checking",
                                  "waiting_player",
                                  "waiting_admin",
                                  "claimed",
                                  "closed",
                                ].map((key, index) => [key, c.states[index]]),
                                ...[
                                  "communication",
                                  "teamkills",
                                  "cheating",
                                  "chat",
                                  "player_name",
                                  "other",
                                ].map((key, index) => [
                                  key,
                                  c.categories[index],
                                ]),
                                ["priority_high", c.high],
                                ["priority_normal", c.normal],
                              ].map(([key, title]) => (
                                <TextField
                                  key={key}
                                  select
                                  label={`${c.tag} · ${title}`}
                                  value={settings.forum_tags[key] || ""}
                                  onChange={(e) => {
                                    const tags = { ...settings.forum_tags };
                                    if (e.target.value)
                                      tags[key] = e.target.value;
                                    else delete tags[key];
                                    setSettings({
                                      ...settings,
                                      forum_tags: tags,
                                    });
                                  }}
                                >
                                  <MenuItem value="">{c.noTag}</MenuItem>
                                  {availableTags.map((tag) => (
                                    <MenuItem key={tag.id} value={tag.id}>
                                      {tag.name}
                                    </MenuItem>
                                  ))}
                                </TextField>
                              ))}
                            </Stack>
                          </AccordionDetails>
                        </Accordion>
                      )}
                    </>
                  )}
                  <Button
                    disabled={
                      busy ||
                      !forumDirty ||
                      (settings.forum_enabled &&
                        (!selectedForum?.private ||
                          (selectedForum?.requires_tag &&
                            !settings.forum_tags.default)))
                    }
                    onClick={() =>
                      run(async () => {
                        const data = await request("forum", "PUT", {
                          forum_enabled: settings.forum_enabled,
                          forum_id: settings.forum_id,
                          forum_tags: settings.forum_tags,
                        });
                        mergeSaved(data.config, forumFields);
                        setSavedForum(pickFields(data.config, forumFields));
                      }, u.forumSaved)
                    }
                    variant="contained"
                    sx={{ alignSelf: "flex-start" }}
                  >
                    {c.forumSave}
                  </Button>
                  {forumDirty && (
                    <Typography variant="caption" color="text.secondary">
                      {u.unsaved}
                    </Typography>
                  )}
                </Stack>
              </ConfigFormSection>
            </Box>
            <Stack
              role="tabpanel"
              id="report-panel-assistance"
              aria-labelledby="report-tab-assistance"
              spacing={3}
              hidden={section !== "all" && section !== "assistance"}
              sx={{
                ...(section !== "all" && section !== "assistance"
                  ? { display: "none" }
                  : {}),
              }}
            >
              <ConfigFormSection
                id="assistance-source"
                title={u.sourceTitle}
                description={u.sourceHelp}
              >
                <Stack spacing={2}>
                  <TextField
                    label={c.source}
                    multiline
                    minRows={4}
                    value={source}
                    inputProps={{ maxLength: 30000 }}
                    onChange={(e) => setSource(e.target.value)}
                  />
                  <Button
                    disabled={busy || !source.trim()}
                    onClick={() =>
                      run(
                        async () =>
                          setProfile(
                            (await request("profile-draft", "POST", { source }))
                              .profile
                          ),
                        u.draftReady
                      )
                    }
                    variant="contained"
                    sx={{ alignSelf: "flex-start" }}
                  >
                    {c.draft}
                  </Button>
                </Stack>
              </ConfigFormSection>
              <ConfigFormSection
                id="assistance-review"
                title={u.reviewTitle}
                status={
                  hasContent
                    ? approved
                      ? u.configured
                      : u.needsReview
                    : u.noContent
                }
                statusColor={approved ? "success" : "default"}
              >
                {!hasContent && (
                  <Alert
                    severity={
                      settings.profile && settings.approved_by
                        ? "warning"
                        : "info"
                    }
                  >
                    <AlertTitle>{u.emptyTitle}</AlertTitle>
                    {settings.profile && settings.approved_by
                      ? u.legacyEmpty
                      : u.emptyHelp}
                  </Alert>
                )}
                {profile && hasContent && (
                  <>
                    <Typography color="text.secondary" sx={{ mb: 2 }}>
                      {c.review}
                    </Typography>
                    <Stack
                      direction="row"
                      spacing={1}
                      useFlexGap
                      flexWrap="wrap"
                      sx={{ mb: 2 }}
                    >
                      <Chip
                        size="small"
                        label={`${c.public}: ${profile.public_knowledge.length}`}
                      />
                      <Chip
                        size="small"
                        label={`${c.internal}: ${profile.internal_rules.length}`}
                      />
                    </Stack>
                    {[
                      ["public_knowledge", c.public],
                      ["internal_rules", c.internal],
                    ].map(([group, title]) => (
                      <Stack key={group} spacing={2}>
                        <Typography variant="h6">{title}</Typography>
                        {!profile[group].length && (
                          <Typography variant="body2" color="text.secondary">
                            {group === "public_knowledge"
                              ? u.noPublic
                              : u.noRules}
                          </Typography>
                        )}
                        {profile[group].map((entry, index) => (
                          <Stack
                            key={`${group}-${index}`}
                            spacing={1}
                            sx={{
                              border: "1px solid",
                              borderColor: "divider",
                              p: 2,
                            }}
                          >
                            <Button
                              onClick={() =>
                                setProfile((p) => ({
                                  ...p,
                                  [group]: p[group].filter(
                                    (_, i) => i !== index
                                  ),
                                }))
                              }
                            >
                              {c.remove}
                            </Button>
                            {(group === "public_knowledge"
                              ? [
                                  ["question", c.question],
                                  ["answer", c.answer],
                                  ["source", c.evidence],
                                ]
                              : [
                                  ["title", c.titleRule],
                                  ["instruction", c.instruction],
                                  ["source", c.evidence],
                                  ["player_notice", c.notice],
                                  ["match_text", c.match],
                                ]
                            ).map(([field, label]) => (
                              <TextField
                                key={field}
                                label={label}
                                multiline
                                value={entry[field]}
                                inputProps={
                                  field === "answer"
                                    ? { maxLength: 500 }
                                    : undefined
                                }
                                helperText={
                                  field === "answer"
                                    ? `${entry.answer.length}/500`
                                    : undefined
                                }
                                onChange={(e) =>
                                  updateEntry(
                                    group,
                                    index,
                                    field,
                                    e.target.value
                                  )
                                }
                              />
                            ))}
                            {group === "internal_rules" && (
                              <>
                                <TextField
                                  select
                                  label={c.category}
                                  value={entry.category}
                                  onChange={(e) =>
                                    updateEntry(
                                      group,
                                      index,
                                      "category",
                                      e.target.value
                                    )
                                  }
                                >
                                  {[
                                    "communication",
                                    "teamkills",
                                    "cheating",
                                    "chat",
                                    "player_name",
                                    "other",
                                  ].map((category, index) => (
                                    <MenuItem key={category} value={category}>
                                      {c.categories[index]}
                                    </MenuItem>
                                  ))}
                                </TextField>
                                <TextField
                                  select
                                  label={c.check}
                                  value={entry.evidence_mode}
                                  onChange={(e) =>
                                    updateEntry(
                                      group,
                                      index,
                                      "evidence_mode",
                                      e.target.value
                                    )
                                  }
                                >
                                  {[
                                    ["manual", c.manual],
                                    ["exact_chat", c.exactChat],
                                    ["exact_name", c.exactName],
                                  ].map(([value, label]) => (
                                    <MenuItem key={value} value={value}>
                                      {label}
                                    </MenuItem>
                                  ))}
                                </TextField>
                                {[
                                  ["message", c.warn],
                                  ["kick", c.kick],
                                ].map(([action, label]) => (
                                  <FormControlLabel
                                    key={action}
                                    label={label}
                                    control={
                                      <Checkbox
                                        disabled={
                                          action === "kick" && !canActions
                                        }
                                        checked={entry.allowed_actions.includes(
                                          action
                                        )}
                                        onChange={(e) =>
                                          updateEntry(
                                            group,
                                            index,
                                            "allowed_actions",
                                            e.target.checked
                                              ? [
                                                  ...entry.allowed_actions,
                                                  action,
                                                ]
                                              : entry.allowed_actions.filter(
                                                  (a) => a !== action
                                                )
                                          )
                                        }
                                      />
                                    }
                                  />
                                ))}
                              </>
                            )}
                          </Stack>
                        ))}
                      </Stack>
                    ))}
                    {approved && (
                      <Typography>
                        {c.approved}: {settings.approved_by}
                      </Typography>
                    )}
                    <Button
                      disabled={busy || approved || !hasContent}
                      variant="contained"
                      sx={{ mt: 2 }}
                      onClick={() =>
                        run(async () => {
                          const data = await request("approve", "POST", {
                            profile,
                            expected_digest: settings.approved_digest,
                          });
                          mergeSaved(data.config, [
                            "profile",
                            "approved_digest",
                            "approved_by",
                            "approved_at",
                          ]);
                          setProfile(data.config.profile);
                        }, u.profileApproved)
                      }
                    >
                      {c.approve}
                    </Button>
                  </>
                )}
              </ConfigFormSection>
              <ConfigFormSection
                id="assistance-activation"
                title={u.activationTitle}
                description={u.activationHelp}
                status={
                  activationDirty
                    ? u.unsaved
                    : savedActivation?.enabled
                    ? u.on
                    : u.off
                }
                statusColor={
                  !activationDirty && savedActivation?.enabled
                    ? "success"
                    : "default"
                }
              >
                <Stack spacing={2}>
                  {!approved && (
                    <Alert severity="info">{u.activationBlocked}</Alert>
                  )}
                  <FormControlLabel
                    label={c.enabled}
                    control={
                      <Switch
                        checked={settings.enabled}
                        disabled={busy || (!approved && !settings.enabled)}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            enabled: e.target.checked,
                          })
                        }
                      />
                    }
                  />
                  <TextField
                    select
                    label={c.mode}
                    disabled={busy || !approved}
                    value={settings.mode}
                    onChange={(e) =>
                      setSettings({ ...settings, mode: e.target.value })
                    }
                  >
                    <MenuItem value="shadow">{c.shadow}</MenuItem>
                    <MenuItem value="active">{c.active}</MenuItem>
                  </TextField>
                  <FormControlLabel
                    label={c.actions}
                    control={
                      <Switch
                        checked={settings.new_actions_enabled}
                        disabled={busy || !canActions || !approved}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            new_actions_enabled: e.target.checked,
                          })
                        }
                      />
                    }
                  />
                  <Alert severity="info">{c.info}</Alert>
                  <Button
                    disabled={
                      busy ||
                      !activationDirty ||
                      (settings.enabled && !approved)
                    }
                    variant="contained"
                    sx={{ alignSelf: "flex-start" }}
                    onClick={() =>
                      run(async () => {
                        const data = await request(
                          "activation",
                          "PUT",
                          pickFields(settings, activationFields)
                        );
                        mergeSaved(data.config, activationFields);
                        setSavedActivation(
                          pickFields(data.config, activationFields)
                        );
                      }, u.activationSaved)
                    }
                  >
                    {c.save}
                  </Button>
                  <Typography>
                    {c.open}:{" "}
                    {Object.values(counts).reduce((sum, n) => sum + n, 0)}
                  </Typography>
                </Stack>
              </ConfigFormSection>
            </Stack>
          </>
        )}
      </Stack>
    </Box>
  );
}
