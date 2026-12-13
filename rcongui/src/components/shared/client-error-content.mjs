import { translateOperatorMessage } from '../../i18n/operator-messages.js';
import { playerEditorError } from '../../hooks/player-editor-errors.mjs';

// Translate recognized operator feedback; retain unknown server content only as diagnostics.
export function clientErrorContent(error, translate) {
  const raw = error?.text ?? error?.message;
  const diagnostic = typeof raw === 'string' ? raw : '';
  const recognized = translateOperatorMessage(diagnostic, translate, { preserveUnknown: false });
  const message = recognized || (error?.name === 'NotJSONResponseError'
    ? translate('sharedOperations.http.invalidJson')
    : playerEditorError(error, translate, 'errors.requestFailed'));
  return { message, diagnostic };
}
