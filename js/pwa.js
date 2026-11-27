// PWA registration, install prompt handling, and offline status indicator

let deferredInstallPrompt = null;

export function initPWA({ onInstallAvailable, onInstalled, onConnectionChange } = {}) {
  // Register Service Worker when served over http(s) or localhost
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', async () => {
      try {
        await navigator.serviceWorker.register('./sw.js', { scope: './' });
      } catch (err) {
        console.warn('Service Worker registration skipped:', err);
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (onInstallAvailable) onInstallAvailable(true);
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (onInstallAvailable) onInstallAvailable(false);
    if (onInstalled) onInstalled();
  });

  const updateOnlineStatus = () => {
    if (onConnectionChange) onConnectionChange(navigator.onLine);
  };
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();
}

export async function promptInstallApp() {
  if (!deferredInstallPrompt) return { outcome: 'unavailable' };
  deferredInstallPrompt.prompt();
  const result = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  return result;
}

export function isRunningStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

