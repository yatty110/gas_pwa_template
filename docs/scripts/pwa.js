/**
 * PWA lifecycle helpers: Service Worker registration and progressive install button.
 *
 * Install UI behavior:
 * - Prefers the modern Web Install API (navigator.install()) when supported.
 * - Falls back to the Chromium beforeinstallprompt event when unavailable.
 * - Keeps the install button hidden on browsers that support neither (such as iOS Safari
 *   and Firefox), where users can still install via the browser's built-in menu.
 */

/**
 * Registers the same-origin Service Worker using relative paths so it works under
 * GitHub Pages project subpaths (https://<user>.github.io/<repo>/).
 */
export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    return;
  }

  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (err) {
    console.error('Service Worker registration failed:', err);
  }
}

/**
 * Wires up the optional install button with Web Install API + beforeinstallprompt fallback.
 *
 * @param {{
 *   installButton: HTMLButtonElement | null,
 *   statusElement: HTMLElement | null
 * }} elements
 */
export function setupInstallButton({ installButton, statusElement }) {
  if (!installButton || !statusElement) {
    return;
  }

  // Do not show install button if already launched in standalone PWA mode.
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  if (isStandalone) {
    return;
  }

  const supportsWebInstall = typeof Navigator.prototype.install === 'function';
  let deferredInstallPrompt;

  if (supportsWebInstall) {
    installButton.hidden = false;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;

    // Prefer navigator.install() when both mechanisms are available.
    if (!supportsWebInstall) {
      installButton.hidden = false;
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = undefined;
    installButton.hidden = true;
    showInstallStatus(statusElement, 'アプリがインストールされました。');
  });

  installButton.addEventListener('click', async () => {
    if (installButton.getAttribute('aria-disabled') === 'true') {
      return;
    }
    // Use aria-disabled instead of disabled so activating the button does not drop focus.
    installButton.setAttribute('aria-disabled', 'true');

    try {
      if (supportsWebInstall) {
        // Must run directly inside the click handler to preserve transient user activation.
        await navigator.install();
        showInstallStatus(statusElement, 'アプリがインストールまたは起動されました。');
        installButton.hidden = true;
      } else if (deferredInstallPrompt) {
        // Save and clear the single-use event before awaiting the user's choice.
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = undefined;
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;

        showInstallStatus(
          statusElement,
          outcome === 'accepted'
            ? 'アプリがインストールされました。'
            : 'インストールがキャンセルされました。'
        );

        if (!deferredInstallPrompt) {
          installButton.hidden = true;
        }
      }
    } catch (error) {
      if (error && error.name === 'AbortError') {
        showInstallStatus(
          statusElement,
          'インストールがキャンセルされたか、完了できませんでした。'
        );
      } else {
        showInstallStatus(statusElement, 'インストールを開始できませんでした。');
        console.error(error);
      }
    } finally {
      installButton.removeAttribute('aria-disabled');
    }
  });
}

/**
 * @param {HTMLElement} statusElement
 * @param {string} message
 */
function showInstallStatus(statusElement, message) {
  statusElement.textContent = message;
  statusElement.hidden = false;
}
