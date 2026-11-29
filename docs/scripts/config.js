/**
 * Client-side configuration storage for the GAS API endpoint and token.
 *
 * Keeping the GAS URL and token in browser localStorage lets you host this
 * template publicly on GitHub Pages without committing secrets to Git.
 * If your app uses a public endpoint (for example with Google Identity Services
 * ID-token auth), you may hardcode DEFAULT_GAS_API_URL below.
 */

const STORAGE_KEY_GAS_URL = 'gas_pwa_template.gas_api_url';
const STORAGE_KEY_API_TOKEN = 'gas_pwa_template.api_token';

/** Optional fixed GAS Web App /exec URL if you do not want users to type it. */
export const DEFAULT_GAS_API_URL = '';

/**
 * Loads saved API settings from localStorage, falling back to defaults.
 *
 * @returns {{ gasApiUrl: string, apiToken: string }}
 */
export function loadApiSettings() {
  try {
    const savedUrl = window.localStorage.getItem(STORAGE_KEY_GAS_URL) || '';
    const savedToken = window.localStorage.getItem(STORAGE_KEY_API_TOKEN) || '';
    return {
      gasApiUrl: savedUrl.trim() || DEFAULT_GAS_API_URL,
      apiToken: savedToken
    };
  } catch (err) {
    // Storage can fail in restricted private browsing modes.
    return {
      gasApiUrl: DEFAULT_GAS_API_URL,
      apiToken: ''
    };
  }
}

/**
 * Persists API settings in localStorage.
 *
 * @param {{ gasApiUrl: string, apiToken: string }} settings
 */
export function saveApiSettings(settings) {
  window.localStorage.setItem(STORAGE_KEY_GAS_URL, settings.gasApiUrl.trim());
  window.localStorage.setItem(STORAGE_KEY_API_TOKEN, settings.apiToken);
}

/**
 * Clears saved API settings from localStorage.
 */
export function clearApiSettings() {
  window.localStorage.removeItem(STORAGE_KEY_GAS_URL);
  window.localStorage.removeItem(STORAGE_KEY_API_TOKEN);
}

/**
 * Validates that the URL looks like a deployed GAS Web App /exec URL.
 *
 * @param {string} rawUrl
 * @returns {{ valid: boolean, normalizedUrl?: string, message?: string }}
 */
export function validateGasApiUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, message: 'GAS WebアプリURLを入力してください。' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (err) {
    return { valid: false, message: 'URLの形式が正しくありません。' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, message: 'https:// で始まるURLを指定してください。' };
  }

  if (parsed.hostname !== 'script.google.com') {
    return {
      valid: false,
      message: 'GASのデプロイURL (https://script.google.com/...) を指定してください。'
    };
  }

  if (parsed.pathname.endsWith('/dev')) {
    return {
      valid: false,
      message: '/dev URLはテストデプロイ専用のためクロスオリジンfetchでは動作しません。本番デプロイの /exec URLを使用してください。'
    };
  }

  if (!parsed.pathname.endsWith('/exec')) {
    return {
      valid: false,
      message: '末尾が /exec のGASウェブアプリURLを指定してください。'
    };
  }

  // Strip query parameters/fragments so base URL stays clean.
  return {
    valid: true,
    normalizedUrl: parsed.origin + parsed.pathname
  };
}
