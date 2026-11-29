/**
 * Google Apps Script JSON API Template (doGet / doPost)
 *
 * Constraints when calling GAS cross-origin from GitHub Pages:
 * 1. GAS cannot respond to CORS preflight (OPTIONS) requests and cannot set custom HTTP
 *    response headers. Clients send POST requests with "Content-Type: text/plain;charset=utf-8"
 *    and pass the token inside the JSON body.
 * 2. ContentService always returns HTTP 200 (via 302 redirect). Application-level
 *    success/failure is carried in the JSON envelope: { ok, data, error }.
 * 3. Cross-origin fetch requires deploying with access "Anyone" (ANYONE_ANONYMOUS),
 *    so doPost verifies API_TOKEN before handling any action.
 */

const PROP_KEY_API_TOKEN = 'API_TOKEN';

/**
 * Read-only health check endpoint (no sensitive data).
 *
 * @param {GoogleAppsScript.Events.DoGet} e
 * @returns {GoogleAppsScript.Content.TextOutput}
 */
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'health';

  if (action !== 'health') {
    return buildJsonResponse_(false, null, {
      code: 'METHOD_NOT_ALLOWED',
      message: 'Use POST for API actions. GET only supports action=health.'
    });
  }

  return buildJsonResponse_(true, {
    status: 'ok',
    authConfigured: isApiTokenConfigured_(),
    serverTime: new Date().toISOString()
  }, null);
}

/**
 * Authenticated RPC-style JSON API endpoint.
 * Request body: { action: string, token: string, payload?: object }
 *
 * Replace or extend the switch cases below with your application actions.
 * When adding writes to SpreadsheetApp or PropertiesService, wrap them with
 * LockService.getScriptLock().
 *
 * @param {GoogleAppsScript.Events.DoPost} e
 * @returns {GoogleAppsScript.Content.TextOutput}
 */
function doPost(e) {
  try {
    const request = parsePostBody_(e);
    const authResult = verifyApiToken_(request.token);
    if (!authResult.ok) {
      return buildJsonResponse_(false, null, authResult.error);
    }

    const payload = request.payload && typeof request.payload === 'object'
      ? request.payload
      : {};

    switch (request.action) {
      case 'echo':
        return buildJsonResponse_(true, handleEcho_(payload), null);

      default:
        return buildJsonResponse_(false, null, {
          code: 'UNKNOWN_ACTION',
          message: 'Unsupported action: ' + String(request.action || '')
        });
    }
  } catch (err) {
    const code = err && err.code ? err.code : 'INTERNAL_ERROR';
    const message = err && err.message ? err.message : 'Unexpected server error.';
    return buildJsonResponse_(false, null, { code: code, message: message });
  }
}

/**
 * Minimal POST connectivity sample action. Replace with your own handlers.
 *
 * @param {{ message?: unknown }} payload
 * @returns {{ echoedMessage: string, serverTime: string }}
 */
function handleEcho_(payload) {
  const message = typeof payload.message === 'string' ? payload.message.trim() : '';
  if (message.length === 0) {
    throw createApiError_('VALIDATION_ERROR', 'message is required.');
  }

  return {
    echoedMessage: message,
    serverTime: new Date().toISOString()
  };
}

/**
 * @param {GoogleAppsScript.Events.DoPost} e
 * @returns {{ action: string, token: string, payload?: object }}
 */
function parsePostBody_(e) {
  const rawBody = e && e.postData && e.postData.contents;
  if (!rawBody) {
    throw createApiError_('INVALID_REQUEST', 'Request body is empty.');
  }

  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch (parseErr) {
    throw createApiError_('INVALID_JSON', 'Request body must be valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw createApiError_('INVALID_REQUEST', 'Request body must be a JSON object.');
  }

  return parsed;
}

/**
 * @returns {boolean}
 */
function isApiTokenConfigured_() {
  const expected = PropertiesService.getScriptProperties().getProperty(PROP_KEY_API_TOKEN);
  return Boolean(expected && expected.trim().length > 0);
}

/**
 * Verifies API_TOKEN stored in Script Properties (fails closed when unset).
 * For multi-user public apps, replace this check with Google Identity Services
 * ID-token (JWT) verification.
 *
 * @param {unknown} providedToken
 * @returns {{ ok: boolean, error?: { code: string, message: string } }}
 */
function verifyApiToken_(providedToken) {
  const expected = PropertiesService.getScriptProperties().getProperty(PROP_KEY_API_TOKEN);
  if (!expected || expected.trim().length === 0) {
    return {
      ok: false,
      error: {
        code: 'AUTH_NOT_CONFIGURED',
        message: 'API_TOKEN is not set in GAS Script Properties.'
      }
    };
  }

  if (typeof providedToken !== 'string' || !timingSafeEqual_(providedToken, expected.trim())) {
    return {
      ok: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Invalid API token.'
      }
    };
  }

  return { ok: true };
}

/**
 * Constant-time string comparison.
 *
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 */
function timingSafeEqual_(left, right) {
  const maxLength = Math.max(left.length, right.length);
  let mismatch = left.length === right.length ? 0 : 1;

  for (let i = 0; i < maxLength; i += 1) {
    const leftCode = i < left.length ? left.charCodeAt(i) : 0;
    const rightCode = i < right.length ? right.charCodeAt(i) : 0;
    mismatch |= leftCode ^ rightCode;
  }

  return mismatch === 0;
}

/**
 * @param {boolean} ok
 * @param {object|null} data
 * @param {{ code: string, message: string }|null} error
 * @returns {GoogleAppsScript.Content.TextOutput}
 */
function buildJsonResponse_(ok, data, error) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: ok, data: data, error: error }))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * @param {string} code
 * @param {string} message
 * @returns {Error}
 */
function createApiError_(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}
