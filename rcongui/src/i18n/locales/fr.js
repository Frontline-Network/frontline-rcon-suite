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

Object.assign(fr.settings.campaigns.vipLifecycle, {
  activityHelp: "Messages personnels adaptés au statut du VIP d’essai et acheté, en respectant le temps de jeu minimum et les délais entre contacts.",
  activityFrequency: "Une fois par visite, avec un délai entre contacts",
  oncePerTrial: "Une fois par phase d’essai",
  oncePerPaidPeriod: "Une fois par phase du VIP acheté",
});
Object.assign(fr.settings.campaigns.vipLifecycle.rules, {
  paid_active: { title: "VIP acheté actif", description: "La période achetée est active au-delà de la fenêtre de rappel." },
  paid_expiring: { title: "VIP acheté bientôt expiré", description: "La période achetée se termine dans la fenêtre de rappel configurée." },
  paid_expired: { title: "VIP acheté expiré", description: "La période achetée est terminée et aucun VIP n’est actif sur ce serveur." },
});

export default fr;
