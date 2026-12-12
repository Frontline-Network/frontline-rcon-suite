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
fr.maps.objectivesMetadataUnavailable = "L’orientation et la carte tactique de cette nouvelle carte ne sont pas encore confirmées. La sélection des objectifs reste donc désactivée pour le moment.";

export default fr;
