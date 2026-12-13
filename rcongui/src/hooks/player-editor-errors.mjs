// Format only errors owned by the player editors; retain the original Error for diagnostics.
const controlledMessages = {
  'Expected a language code': 'playerEditor.validation.languageMissing',
  'Conflicting language fields': 'playerEditor.validation.languageConflict',
};

export function playerEditorError(error, translate, fallbackKey) {
  const message = typeof error === 'string' ? error : error?.message;
  if (error?.name === 'CsrfError') {
    for (const suffix of ['csrfSessionChanged', 'csrfRequestRejected']) {
      const key = `sharedOperations.http.${suffix}`;
      if (['de', 'en', 'fr'].some(lng => translate(key, { lng }) === message)) return translate(key);
    }
    return translate('sharedOperations.http.csrfSessionChanged');
  }
  if ((error?.name === 'AuthError' || error?.name === 'PermissionError') && message) {
    const keys = error.name === 'AuthError'
      ? ['notAuthenticated', 'signInRequired', 'sessionExpired'] : ['notAuthorized'];
    for (const suffix of keys) {
      const key = `sharedOperations.http.${suffix}`;
      if (['de', 'en', 'fr'].some(lng => translate(key, { lng }) === message)) return translate(key);
    }
    return message;
  }
  if (typeof message === 'string' && Object.hasOwn(controlledMessages, message)) {
    return translate(controlledMessages[message]);
  }
  if (typeof message === 'string' && /^Player .+ was not found\. The (?:soldier|account) could not be updated\.$/.test(message)) {
    return translate('playerEditor.validation.playerMissing');
  }
  if (error?.name === 'ConnectionError' || error?.name === 'CRCONServerDownError' ||
      (error?.name === 'TypeError' && /^(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.)$/.test(message))) {
    return translate('sharedOperations.http.connectionProblem');
  }
  return translate(fallbackKey);
}
