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
