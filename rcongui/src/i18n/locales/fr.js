import { logEventsFr } from "./log-events.js";
// French catalog with reviewed overrides; production rollout requires full validation.
import draft from "./fr-draft.json";
import { playerLanguagesFr } from "./player-languages.js";
import { actionsFr } from "./fr-actions.js";
import { autobalancerFr } from "./fr-autobalancer.js";
import { frenchCore } from "./fr-core.js";
import { incidentsFr } from "./fr-incidents.js";
import { commonFr } from "./fr-common.js";
import { campaignsFr } from "./fr-campaigns.js";
import { navigationFr, sidebarFr } from "./fr-navigation.js";
import { mapsFr } from "./fr-maps.js";
import { accountInterfaceFr } from "./fr-account-interface.js";
import { remainingSettingsFr } from "./fr-settings-remaining.js";
import { otherSettingsFr } from "./fr-settings-others.js";
import { discordReportsFr } from "./fr-discord-reports.js";

const fr = {
  mobileLive: {
    searchOrAdd: "Rechercher ou ajouter",
    addValue: "Ajouter « {{value}} »",
    openCases: "{{count}} en cours",
    events_one: "{{count}} événement",
    events_other: "{{count}} événements",
    emptyLog: "Aucun événement pour le moment",
    extraFilters: "Filtres supplémentaires actifs",
    viewFilterHelp: "Les filtres limitent les événements affichés. La surbrillance signale les entrées correspondantes.",
    queryFilterHelp: "Choisissez les événements à charger. Ce navigateur mémorise votre choix.",
    include: "Inclure",
    exclude: "Exclure",
    accountOnly: "Enregistré uniquement pour votre compte.",
    unsorted: "Sans tri",
    ascending: "Croissant",
    descending: "Décroissant",
    emptyRoster: "Aucun joueur en ligne",
    autoRoster: "La liste se met à jour automatiquement dès qu’un joueur rejoint le serveur.",
    checkFilters: "Modifiez la recherche ou les filtres pour afficher plus de joueurs.",
    ruleCheck: "Tester les règles",
    rulePlayers: "Nombre de joueurs",
    ruleWhen: "Si",
    ruleThen: "Alors",
    ruleAlways: "Sans condition",
    ruleNone: "Aucune règle configurée",
    ruleMatch: "Règles correspondantes",
    ruleIncomplete: "Ces règles nécessitent des valeurs de test supplémentaires.",
    ruleInvalid: "Vérifier le brouillon",
    ruleUnavailable: "Test indisponible",
    ruleWelcome: "Modifier le message d’accueil",
    ruleCooldown: "Modifier le délai de changement d’équipe",
    ruleWithout: "Hors de la plage",
    kickReasonTitle: "Motif d’expulsion",
    banReasonTitle: "Motif de bannissement",
    findReason: "Rechercher un motif",
    useReason: "Utiliser ce motif",
    draftReason: "Seul le texte est copié. Vous pouvez encore le modifier.",
    draftLabel: "Brouillon",
    namePreview: "Aperçu du nom en jeu",
    namePrevious: "Nom actuel",
    nameRestore: "Rétablir le nom",
    nameNew: "Nouveau nom",
    nameScope: "S’applique uniquement à ce serveur.",
    previewTitle: "Aperçu",
    testPhrase: "Tester le filtre",
    localOnly: "Recherche locale des termes de votre brouillon dans le texte. Le filtrage en jeu peut différer.",
    kickNotice: "{{name}} pourra revenir sur le serveur après l’expulsion.",
    kickNamed: "Expulser {{name}}",
    admin: "Administration",
    soon: "À échéance",
    connected: "Connecté",
    reasonLibrary: "Motifs enregistrés",
    welcomeLibrary: "Messages d’accueil",
    broadcastLibrary: "Annonces",
    ruleLibrary: "Modèles de règles",
    reviewMap: "Vérifier le changement",
    matchEnds: "Changer de carte termine la manche en cours.",
    timeLabel: "Durée",
    names: "Nom",
    plusMap: "Ajouter une carte",
    library: "Bibliothèque",
    thresholds: "Limites",
    actions: "Actions du joueur",
    quick: "Accès rapide",
    tasks: "À traiter",
    next: "À venir",
    score: "Secteurs",
    settings: "Commandes du serveur",
    messages: "Messages",
    records: "Dossiers des joueurs",
    summaryView: "Aperçu",
    range: "Plage de joueurs",
    moreSettings: "Autres réglages",
    channel: "Destination Discord",
    threshold: "À partir de",
    sessions: "Sessions",
    gameSearch: "Carte ou ID de partie",
    summary: "Résumé",
    discardDraft: "Abandonner les modifications et quitter cette page ?",
    match: "Détails de la partie",
    modules: "Intégrations",
    choose: "Sélectionner",
    done: "Terminé",
    sheetHandle: "Afficher ou masquer les détails du joueur",
    table: "Tableau",
    filters: "Filtres",
    matchDetails: "Score et équilibrage",
    axis: "Axe",
    allies: "Alliés",
    players: "Joueurs en ligne",
    server: "Serveur",
    search: "Rechercher un joueur",
    tools: "Filtres et vue en direct",
    select: "Sélection multiple",
    message: "Écrire un message",
    watch: "Surveiller",
    punish: "Sanctionner",
    kick: "Expulser",
    ban: "Bannir",
    templates: "Modèles",
    recipient: "Message à {{name}}",
    findTemplate: "Rechercher un modèle",
    editHint: "Vous pourrez encore modifier le texte.",
    apply: "Utiliser le modèle",
    noTemplates: "Aucun modèle enregistré.",
    moreDetails: "Détails et autres actions",
  },
  logEvents: logEventsFr,
  playerLanguages: playerLanguagesFr,
  ...draft,
  ...frenchCore,
  ...accountInterfaceFr,
  stats: {
    ...draft.stats,
    ...frenchCore.stats,
    gameDetails: {
      ...draft.stats.gameDetails,
      ...frenchCore.stats?.gameDetails,
      refresh: "Actualiser",
      processingTitle: "Statistiques en cours de traitement",
      processingBody: "Les statistiques de la manche sont en cours d’enregistrement. Cette page s’actualise automatiquement.",
    },
  },
  common: commonFr,
  navigation: navigationFr,
  sidebar: sidebarFr,
  maps: mapsFr,
  actions: actionsFr,
  incidents: incidentsFr,
  language: { label: "Langue", de: "Deutsch", en: "English", fr: "Français", loadFailed: "La langue n’a pas pu être chargée. Veuillez réessayer.", storageUnavailable: "Le stockage du navigateur est indisponible. Les préférences locales ne durent que pendant cette visite." },
  settings: {
    ...draft.settings,
    ...remainingSettingsFr,
    others: otherSettingsFr,
    campaigns: campaignsFr,
    discordReports: discordReportsFr,
    configForms: {
      ...draft.settings.configForms,
      autobalancer: autobalancerFr,
    },
  },
};

fr.views.team.gameModes = { ...fr.views.team.gameModes, conquest: "Conquête", domination: "Domination" };

fr.playerIdentity = { ...fr.playerIdentity, links: 'Liens', steamId: 'ID Steam', eosId: 'ID EOS' };
fr.playerEditor = { ...fr.playerEditor,
  validation: { ...fr.playerEditor.validation, playerMissing: 'Joueur introuvable. Rechargez son dossier.', languageConflict: 'Les champs de langue se contredisent. Vérifiez la langue du joueur.', languageMissing: 'Sélectionnez une langue valide pour le joueur.', level: 'Le niveau doit être un nombre valide.', discordId: 'L’identifiant Discord doit être un nombre valide.' },
  account: { ...fr.playerEditor.account, discordId: 'ID Discord' },
  soldier: { ...fr.playerEditor.soldier, eosId: 'ID EOS', description: 'Renseignez les informations manquantes du soldat. Les valeurs existantes sont protégées et ne peuvent pas être modifiées.', nameHelp: 'Nom actuel du joueur en jeu.', clanTagHelp: 'Tag de clan du joueur (quatre caractères maximum).' },
};

fr.fields = { ...fr.fields, vipPlayerPlaceholder: '<Joueur>' };



export default fr;
