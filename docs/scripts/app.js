import {
  clearApiSettings,
  loadApiSettings,
  saveApiSettings,
  validateGasApiUrl
} from './config.js';
import { callGasAction, checkGasHealth } from './api-client.js';
import { registerServiceWorker, setupInstallButton } from './pwa.js';

const elements = {
  networkBadge: document.getElementById('network-badge'),
  installButton: document.getElementById('install-app-button'),
  installStatus: document.getElementById('install-status'),
  settingsDetails: document.getElementById('settings-details'),
  settingsForm: document.getElementById('settings-form'),
  gasUrlInput: document.getElementById('gas-url-input'),
  apiTokenInput: document.getElementById('api-token-input'),
  toggleTokenButton: document.getElementById('toggle-token-visibility'),
  healthCheckButton: document.getElementById('health-check-button'),
  clearSettingsButton: document.getElementById('clear-settings-button'),
  settingsStatus: document.getElementById('settings-status'),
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

  const saved = loadApiSettings();
  elements.gasUrlInput.value = saved.gasApiUrl;
  elements.apiTokenInput.value = saved.apiToken;
  if (saved.gasApiUrl && saved.apiToken) {
    elements.settingsDetails.open = false;
  }

  bindSettingsEvents();
  bindEchoEvents();
}

function updateNetworkBadge() {
  const isOnline = navigator.onLine;
  elements.networkBadge.textContent = isOnline ? 'オンライン' : 'オフライン';
  elements.networkBadge.dataset.state = isOnline ? 'online' : 'offline';
}

function bindSettingsEvents() {
  elements.gasUrlInput.addEventListener('input', () => {
    elements.gasUrlInput.removeAttribute('aria-invalid');
  });

  elements.toggleTokenButton.addEventListener('click', () => {
    const showing = elements.apiTokenInput.type === 'text';
    elements.apiTokenInput.type = showing ? 'password' : 'text';
    elements.toggleTokenButton.setAttribute('aria-pressed', String(!showing));
    elements.toggleTokenButton.textContent = showing ? '表示' : '隠す';
  });

  elements.settingsForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const validation = validateGasApiUrl(elements.gasUrlInput.value);
    if (!validation.valid) {
      elements.gasUrlInput.setAttribute('aria-invalid', 'true');
      elements.gasUrlInput.focus();
      setStatus(elements.settingsStatus, validation.message, 'error');
      return;
    }

    elements.gasUrlInput.value = validation.normalizedUrl;
    saveApiSettings({
      gasApiUrl: validation.normalizedUrl,
      apiToken: elements.apiTokenInput.value.trim()
    });
    setStatus(elements.settingsStatus, '設定をこの端末に保存しました。', 'success');
  });

  elements.healthCheckButton.addEventListener('click', async () => {
    if (isBusy(elements.healthCheckButton)) {
      return;
    }

    const validation = validateGasApiUrl(elements.gasUrlInput.value);
    if (!validation.valid) {
      elements.gasUrlInput.setAttribute('aria-invalid', 'true');
      elements.gasUrlInput.focus();
      setStatus(elements.settingsStatus, validation.message, 'error');
      return;
    }

    setBusy(elements.healthCheckButton, true);
    setStatus(elements.settingsStatus, 'GASへ疎通確認中...', 'neutral');

    try {
      const data = await checkGasHealth(validation.normalizedUrl);
      const authText = data.authConfigured
        ? '設定済み'
        : '未設定 (GAS側で API_TOKEN を設定してください)';
      setStatus(
        elements.settingsStatus,
        '接続OK / API_TOKEN: ' + authText,
        data.authConfigured ? 'success' : 'error'
      );
    } catch (error) {
      setStatus(elements.settingsStatus, formatErrorMessage(error), 'error');
    } finally {
      setBusy(elements.healthCheckButton, false);
    }
  });

  elements.clearSettingsButton.addEventListener('click', () => {
    clearApiSettings();
    elements.gasUrlInput.value = '';
    elements.apiTokenInput.value = '';
    elements.gasUrlInput.removeAttribute('aria-invalid');
    elements.echoResponse.hidden = true;
    setStatus(elements.settingsStatus, '設定を消去しました。', 'neutral');
    setStatus(elements.echoStatus, '', 'neutral');
  });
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
      elements.settingsDetails.open = true;
      setStatus(
        elements.echoStatus,
        '先に「API接続設定」でGAS URLとAPIトークンを保存してください。',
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
