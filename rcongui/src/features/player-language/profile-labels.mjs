const actionTypes = {
  message: 'MESSAGE', punish: 'PUNISH', kick: 'KICK', temp_ban: 'TEMPBAN', perma_ban: 'PERMABAN',
};

// Translate controlled metadata only. Original and delivered messages stay untouched.
export function playerMessageActionLabel(action, translate) {
  return Object.hasOwn(actionTypes, action)
    ? translate(`actions.types.${actionTypes[action]}`)
    : String(action || translate('common.unknown'));
}

export function playerLanguageLabel(language, locale, translate) {
  if (language === 'de+en') return translate('playerLanguages.bilingual');
  if (language === 'legacy') return translate('playerLanguages.originalLanguage');
  if (!language) return translate('common.unknown');
  try { return new Intl.DisplayNames([locale || 'en'], { type: 'language' }).of(language) || language; }
  catch { return String(language); }
}
