// Entry point: pick a backend, start the app, register the service worker.
import config from './supabase-config.js';
import { App } from './ui/app.js';
import { detectLanguage, setLanguage } from './ui/i18n.js';
import { OfflineBackend, SupabaseBackend } from './net/backend.js';

async function pickBackend() {
  // end-to-end tests inject a mock backend module
  if (globalThis.__JB_BACKEND_MODULE__) {
    const mod = await import(globalThis.__JB_BACKEND_MODULE__);
    return new mod.MockBackend();
  }
  if (config.url && config.publishableKey && globalThis.supabase?.createClient) {
    return new SupabaseBackend(config, globalThis.supabase.createClient);
  }
  return new OfflineBackend();
}

async function main() {
  setLanguage(detectLanguage());
  const backend = await pickBackend();
  const app = new App({ backend });
  globalThis.__jb = app; // handy for debugging and tests
  await app.start(document.getElementById('app'));
  if (backend.onLeaderboard) backend.onLeaderboard(() => app.views.friends.refreshSoon());
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

main();
