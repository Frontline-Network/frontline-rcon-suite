import i18n from '@/i18n';
import { playerEvidenceCopy } from '@/i18n/locales/player-evidence';

for (const [language, entries] of Object.entries(playerEvidenceCopy)) {
  i18n.addResourceBundle(language, 'playerEvidence', entries, true, true);
}
export const evidenceLocale = () => ({ de: 'de-DE', en: 'en-GB', fr: 'fr-FR' }[i18n.resolvedLanguage || i18n.language] || 'en-GB');
export const copy = (text, values = {}) => typeof text !== 'string' ? text : i18n.t(text, { ns: 'playerEvidence', keySeparator: false, nsSeparator: false, defaultValue: text, ...values });
// Resolve labels when read, so language changes also update module-level enums.
export const evidenceLabels = labels => new Proxy(labels, { get: (target, key) => typeof target[key] === 'string' ? copy(target[key]) : target[key] });

export const actionTypeLabel = type => i18n.t(`actions.types.${type}`, { defaultValue: type });
export const logTypeLabel = type => i18n.t(`logEvents.${type}`, { defaultValue: type });
