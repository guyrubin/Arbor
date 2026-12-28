// B-LOOP-17: before anything reads the time — the sweep's `?now=` clock,
// DEV server only (lib/devClockBoot.ts; dropped from production builds).
import './lib/devClockBoot';
// B-GAME-07d (g): FIRST — a local-only `/?proof=sneak` visit writes its device
// state before the Kid Mode gate and the language provider read storage.
import './components/kidmode/proofVisit';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import './design/ds.css';
import './design/kidLegacy.css';
import './design/painted.css';
import {track, setGlobalProps} from './lib/analytics';
import {captureAttribution, attributionProps} from './lib/attribution';
import {captureTrialEntry, trialLanguage} from './lib/trialEntry';
import {trackAppStart} from './lib/loopEvents';
import {installApiBaseShim} from './lib/runtime';
import {initNativeShell} from './lib/native';
import {restoreTheme} from './lib/theme';
import {firebaseEnabled} from './lib/firebase';
import {hydrateDemoFamily} from './lib/demoFamilyHydrate';
import {isPublicGuidePath} from './content/publicHardMoments';
import {capturePurchaseIntent} from './lib/purchaseIntent';
import {installStaleBuildRecovery} from './lib/staleBuild';
import {installKeepInbound} from './lib/keepInbound';

// Deploy skew: a tab opened before a release asks for chunks that release
// removed; reload once into the current build instead of a dead screen.
installStaleBuildRecovery();

// AP-052: restore accent-theme preference before first render so there is no
// flash-of-wrong-theme on load. Runs synchronously — no await needed.
restoreTheme();
capturePurchaseIntent();

// Native shells (iOS/Android) load the bundle from a local origin, so re-point
// relative `/api/*` calls at the remote backend. No-op on the web. Must run
// before any fetch fires.
installApiBaseShim();
void initNativeShell();
// H26 / H30 / B-RESID-02: the share target, Keep-in-Arbor shortcuts and product-domain links.
installKeepInbound();

// Growth loop: capture first-touch attribution (referral/utm/source/market) and
// attach it to every analytics event, then emit install/app_open.
captureTrialEntry(location.search);
const entryLanguage = trialLanguage(location.search);
if (entryLanguage) {
  document.documentElement.lang = entryLanguage;
  document.documentElement.dir = entryLanguage === 'he' ? 'rtl' : 'ltr';
}
const attribution = captureAttribution();
setGlobalProps(() => attributionProps(attribution));
trackAppStart();

const renderApp = async () => {
  const {default: App} = await import('./App.tsx');
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

// B-NEXT-12: public, generic guides never mount authentication, onboarding or
// the family's providers. In local development they also skip demo hydration.
const renderPublicGuides = async () => {
  const {default: PublicGuides} = await import('./components/behaviors/PublicGuides');
  createRoot(document.getElementById('root')!).render(<StrictMode><PublicGuides /></StrictMode>);
};

// B-BOOK-05: DEV-only review route for the new kid book reader
// (`?book=<id>&hero=<sheetId>&lang=en|he&gender=m|f&name=<name>`, see
// components/library/devBookRoute.tsx). `import.meta.env.DEV` is false in
// production builds, so this branch and its chunk are dropped from prod.
const devBookReview = import.meta.env.DEV && new URLSearchParams(window.location.search).has('book');

// B-DIST-01: in the local sandbox (no Firebase) a seeded demo family is written
// into the per-child storage keys BEFORE the first render; no bundle → the app
// renders exactly as before. Never runs with Firebase (prod/stage/dev clouds).
if (isPublicGuidePath(window.location.pathname)) void renderPublicGuides();
else if (devBookReview) void import('./components/library/devBookRoute').then((m) => m.mountDevBookRoute(document.getElementById('root')!));
else if (firebaseEnabled) renderApp();
else void hydrateDemoFamily().catch(() => 'none').finally(renderApp);

// First-party capture of uncaught errors / promise rejections.
window.addEventListener('error', (e) => {
  track('window_error', { message: String(e.message || '').slice(0, 300) });
});
window.addEventListener('unhandledrejection', (e) => {
  track('unhandled_rejection', { reason: String((e as PromiseRejectionEvent).reason || '').slice(0, 300) });
});

// Register without force-activating an update or reloading an active session.
// The browser activates the waiting worker after the prior clients close.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      reg.update?.();
    }).catch(() => {});
  });
}
