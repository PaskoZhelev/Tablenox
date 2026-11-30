import { registerSW } from 'virtual:pwa-register';
import { toast } from '../state/uiStore';

/**
 * Registers the service worker of the production build (none in `vite dev`, so dev and e2e runs are unaffected).
 * A new version is downloaded in the background and waits until the player reloads from the toast, so a game is
 * never reloaded under their hands. An installed app also asks the browser to keep its data.
 */
export function setupPwa(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const updateSW = registerSW({
    onNeedRefresh() {
      toast('A new version of Tablenox is available.', 'info', Infinity, { label: 'Reload', run: () => void updateSW(true) });
    },
    onOfflineReady() {
      toast('Tablenox is ready to work offline.', 'success');
    },
  });
  if (window.matchMedia?.('(display-mode: standalone)').matches) void navigator.storage?.persist?.();
}
