import { loadApiSettings, validateGasApiUrl } from './config.js';
import { callGasAction } from './api-client.js';
import { registerServiceWorker, setupInstallButton } from './pwa.js';

const elements = {
  networkBadge: document.getElementById('network-badge'),
  installButton: document.getElementById('install-app-button'),
  installStatus: document.getElementById('install-status'),
  echoForm: document.getElementById('echo-form'),
  echoMessageInput: document.getElementById('echo-message-input'),
  echoSubmitButton: document.getElementById('echo-submit-button'),
  echoStatus: document.getElementById('echo-status'),
  echoResponse: document.getElementById('echo-response'),
  echoResponseCode: document.getElementById('echo-response-code')
};

function init() {
  registerServiceWorker();
  setupInstallButton({
    installButton: elements.installButton,
    statusElement: elements.installStatus
  });

  updateNetworkBadge();
  window.addEventListener('online', updateNetworkBadge);
  window.addEventListener('offline', updateNetworkBadge);

  bindEchoEvents();
}

function updateNetworkBadge() {
  const isOnline = navigator.onLine;
  elements.networkBadge.textContent = isOnline ? 'オンライン' : 'オフライン';
  elements.networkBadge.dataset.state = isOnline ? 'online' : 'offline';
}

function bindEchoEvents() {
  elements.echoMessageInput.addEventListener('input', () => {
    elements.echoMessageInput.removeAttribute('aria-invalid');
  });

  elements.echoForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isBusy(elements.echoSubmitButton)) {
      return;
    }

    const message = elements.echoMessageInput.value.trim();
    if (!message) {
      elements.echoMessageInput.setAttribute('aria-invalid', 'true');
      elements.echoMessageInput.focus();
      setStatus(elements.echoStatus, 'メッセージを入力してください。', 'error');
      return;
    }

    const settings = loadApiSettings();
    const validation = validateGasApiUrl(settings.gasApiUrl);
    if (!validation.valid || !settings.apiToken) {
      setStatus(
        elements.echoStatus,
        'API接続設定が未完了です。フッターの「接続設定」(./settings.html) から設定してください。',
        'error'
      );
      return;
    }

    setBusy(elements.echoSubmitButton, true);
    setStatus(elements.echoStatus, '送信中...', 'neutral');

    try {
      const data = await callGasAction({
        gasApiUrl: validation.normalizedUrl,
        apiToken: settings.apiToken,
        action: 'echo',
        payload: { message }
      });
      elements.echoResponseCode.textContent = JSON.stringify(data, null, 2);
      elements.echoResponse.hidden = false;
      setStatus(elements.echoStatus, 'GASからの応答を受信しました。', 'success');
    } catch (error) {
      elements.echoResponse.hidden = true;
      setStatus(elements.echoStatus, formatErrorMessage(error), 'error');
    } finally {
      setBusy(elements.echoSubmitButton, false);
    }
  });
}

/**
 * @param {HTMLElement} element
 * @param {string} message
 * @param {'neutral' | 'success' | 'error'} tone
 */
function setStatus(element, message, tone) {
  element.textContent = message;
  if (tone === 'neutral' || !message) {
    delete element.dataset.tone;
  } else {
    element.dataset.tone = tone;
  }
}

/**
 * @param {HTMLButtonElement} button
 * @returns {boolean}
 */
function isBusy(button) {
  return button.getAttribute('aria-disabled') === 'true';
}

/**
 * Uses aria-disabled instead of disabled so focus stays on the button during async calls.
 *
 * @param {HTMLButtonElement} button
 * @param {boolean} busy
 */
function setBusy(button, busy) {
  if (busy) {
    button.setAttribute('aria-disabled', 'true');
  } else {
    button.removeAttribute('aria-disabled');
  }
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function formatErrorMessage(error) {
  if (error && typeof error === 'object' && 'code' in error && 'message' in error) {
    return '[' + error.code + '] ' + error.message;
  }
  return '予期しないエラーが発生しました。';
}

init();
