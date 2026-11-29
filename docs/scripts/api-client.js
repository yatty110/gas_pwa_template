/**
 * Fetch wrapper tailored to Google Apps Script Web App API constraints.
 *
 * Critical GAS constraints enforced here:
 * 1. Simple CORS Request only:
 *    GAS cannot handle OPTIONS preflight requests. Therefore POST requests MUST use
 *    "Content-Type: text/plain;charset=utf-8" (not "application/json") and MUST NOT
 *    attach custom headers such as "Authorization" or "X-API-Key".
 * 2. Redirect handling:
 *    GAS Web Apps return HTTP 302 redirecting to script.googleusercontent.com.
 *    Always keep redirect: "follow" and never use mode: "no-cors" (opaque responses
 *    cannot be read as JSON).
 * 3. Application-level status envelope:
 *    GAS ContentService always returns HTTP 200. Errors are checked via json.ok.
 */

const DEFAULT_TIMEOUT_MS = 15000;

export class GasApiError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {unknown} [cause]
   */
  constructor(code, message, cause) {
    super(message);
    this.name = 'GasApiError';
    this.code = code;
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

/**
 * Calls the read-only GET health endpoint on GAS.
 *
 * @param {string} gasApiUrl
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<{ status: string, authConfigured: boolean, serverTime: string }>}
 */
export async function checkGasHealth(gasApiUrl, options = {}) {
  const healthUrl = new URL(gasApiUrl);
  healthUrl.searchParams.set('action', 'health');

  const response = await fetchWithTimeout(
    healthUrl.toString(),
    {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store'
    },
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );

  return parseGasEnvelope(response);
}

/**
 * Invokes an authenticated RPC action via GAS doPost.
 *
 * @param {{
 *   gasApiUrl: string,
 *   apiToken: string,
 *   action: string,
 *   payload?: object,
 *   timeoutMs?: number
 * }} params
 * @returns {Promise<any>}
 */
export async function callGasAction(params) {
  const {
    gasApiUrl,
    apiToken,
    action,
    payload = {},
    timeoutMs = DEFAULT_TIMEOUT_MS
  } = params;

  const response = await fetchWithTimeout(
    gasApiUrl,
    {
      method: 'POST',
      redirect: 'follow',
      cache: 'no-store',
      // Use text/plain to keep this a CORS simple request (no OPTIONS preflight).
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action,
        token: apiToken,
        payload
      })
    },
    timeoutMs
  );

  return parseGasEnvelope(response);
}

/**
 * Runs fetch with an AbortController timeout because GAS cold starts can stall.
 *
 * @param {string} url
 * @param {RequestInit} init
 * @param {number} timeoutMs
 * @returns {Promise<Response>}
 */
async function fetchWithTimeout(url, init, timeoutMs) {
  if (!navigator.onLine) {
    throw new GasApiError(
      'OFFLINE',
      'オフラインのためAPIに接続できません。ネットワーク接続を確認してください。'
    );
  }

  const controller = new AbortController();
  const timerId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new GasApiError(
        'TIMEOUT',
        'GAS APIからの応答がタイムアウトしました。時間をおいて再試行してください。',
        err
      );
    }
    throw new GasApiError(
      'NETWORK_OR_CORS_ERROR',
      '通信に失敗しました。GASのデプロイ設定 (アクセスできるユーザー: 全員) と /exec URLを確認してください。',
      err
    );
  } finally {
    window.clearTimeout(timerId);
  }
}

/**
 * Parses and validates the { ok, data, error } JSON envelope returned by GAS.
 *
 * @param {Response} response
 * @returns {Promise<any>}
 */
async function parseGasEnvelope(response) {
  const text = await response.text();

  if (!response.ok) {
    throw new GasApiError(
      'HTTP_' + response.status,
      'GASからHTTPエラー (' + response.status + ') が返されました。'
    );
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch (err) {
    // Common GAS failure mode: deployment access is not "Anyone", causing an HTML
    // Google sign-in page or GAS error page to be returned instead of JSON.
    throw new GasApiError(
      'INVALID_JSON_RESPONSE',
      'GASからJSON以外の応答が返されました。アクセス権が「全員」になっているか、スクリプトエラーがないか確認してください。',
      err
    );
  }

  if (!json || typeof json !== 'object' || typeof json.ok !== 'boolean') {
    throw new GasApiError(
      'UNEXPECTED_ENVELOPE',
      'GASのレスポンス形式がテンプレート仕様 ({ ok, data, error }) と一致しません。'
    );
  }

  if (!json.ok) {
    const code = (json.error && json.error.code) || 'API_ERROR';
    const message = (json.error && json.error.message) || 'API処理でエラーが発生しました。';
    throw new GasApiError(code, message);
  }

  return json.data;
}
