import { isNativePlatform, nativePlatform } from "./runtime";
import { isKidModeActive } from "./kidModeGate";
import { closeTop } from "./dialogStack";

/**
 * Native-shell bootstrap (Capacitor). All imports are dynamic so the web bundle
 * never pulls native plugin code, and everything is a no-op on the web.
 */
export async function initNativeShell(): Promise<void> {
  if (!isNativePlatform) return;

  document.documentElement.dataset.platform = nativePlatform; // "ios" | "android"
  document.documentElement.classList.add("is-native", `is-${nativePlatform}`);

  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    // Style.Dark = dark icons (light "Soft Daylight" canvas). Must match capacitor.config.ts StatusBar.style.
    await StatusBar.setStyle({ style: Style.Dark });
    if (nativePlatform === "android") {
      await StatusBar.setBackgroundColor({ color: "#eef2ef" });
    }
  } catch {
    /* status bar unavailable — non-fatal */
  }

  try {
    const { Keyboard, KeyboardResize } = await import("@capacitor/keyboard");
    await Keyboard.setResizeMode({ mode: KeyboardResize.Native });
  } catch {
    /* keyboard plugin unavailable — non-fatal */
  }

  try {
    const { SplashScreen } = await import("@capacitor/splash-screen");
    // The web shell is interactive; hide the splash once React has mounted.
    await SplashScreen.hide();
  } catch {
    /* splash plugin unavailable — non-fatal */
  }

  // STORE-2: configure RevenueCat native billing (StoreKit / Play Billing).
  // No-op when the platform SDK key isn't shipped (pre-launch builds).
  try {
    const { configureNativeBilling } = await import("./nativeBilling");
    await configureNativeBilling();
  } catch {
    /* billing unavailable — purchase surfaces fall back to "coming soon" */
  }

  // Android hardware/gesture back → close the open sheet/dialog first
  // (B-SHELL-22: the dialog stack's top, exactly as Escape), else previous tab
  // (hash history), exit at root. The Learn reader is not a dialog: it pushed
  // its own history entry, so with no dialog open one back reaches its
  // popstate and closes only the reader.
  // iOS interactive edge-swipe-back is the webview system default and is left
  // unblocked (no left-edge gesture handlers anywhere). Non-fatal if absent.
  try {
    const { App } = await import("@capacitor/app");
    void App.addListener("backButton", ({ canGoBack }) => {
      // KID-LOCK (W0.9, LEAK 2): while Kid Mode is open the hardware back
      // button must neither pop the parent hash history nor exit the app —
      // the parent gate (hold + challenge) is the only way out. No-op.
      if (isKidModeActive()) return;
      if (closeTop()) return;
      if (window.history.length > 1 && canGoBack) window.history.back();
      else void App.exitApp();
    });
  } catch {
    /* app plugin unavailable — non-fatal */
  }
}

/**
 * Light selection haptic for tactile feedback on tab/section changes. No-op on
 * web (gated on isNativePlatform; dynamic import keeps native code out of the
 * web bundle). Haptics ≠ motion, so prefers-reduced-motion does not gate this.
 */
export async function selectionHaptic(): Promise<void> {
  if (!isNativePlatform) return;
  try {
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* haptics unavailable — non-fatal */
  }
}

/** index.html's own theme-color, read before it is first changed. */
let plainPaper = "";

/**
 * Painted home (28 Dec 2026): the strip above the page wears the place's wall. On the web that is
 * the theme-color meta; in the native shells the status bar's icons turn light on a dark wall
 * (Capacitor's Style.Dark is "light text for dark backgrounds") and dark on a light one.
 */
export async function paintStatusBar(room: string | null, darkWall: boolean): Promise<void> {
  if (typeof document === "undefined") return;
  const meta = document.querySelector?.('meta[name="theme-color"]');
  plainPaper ||= meta?.getAttribute("content") ?? "";
  // null: no room on screen (Kids Studio), so the strip goes back to the plain paper.
  const wall = room || plainPaper;
  if (!wall) return;
  meta?.setAttribute("content", wall);
  if (!isNativePlatform) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setStyle({ style: darkWall ? Style.Dark : Style.Light });
    if (nativePlatform === "android") await StatusBar.setBackgroundColor({ color: wall });
  } catch {
    /* status bar unavailable, non-fatal */
  }
}
