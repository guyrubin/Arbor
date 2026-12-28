import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Icon } from "../components/ui/Icon";
import { useLanguage } from "./LanguageContext";
import { isKidModeActive, subscribeKidMode } from "../lib/kidModeGate";

/* B-STATUS-01 — one feedback grammar: a toast is for an ERROR or an UNDO (an
   action). Anything that went well answers where it happened, with the one
   Receipt line (components/ui/Receipt.tsx); AI work waits with its one
   PendingLine. Every other `toast(` call site is held to a shrink-only
   baseline by lib/toastRatchet.guard.test.ts — remove one, never add one. */
type ToastType = "success" | "error" | "info";
/** CR-09: an optional single action a toast can offer (e.g. "Retry" on the
 *  billing-return pending toast). A toast that carries an action is NOT
 *  auto-dismissed — a 4 s window is not long enough to read a message and
 *  decide to act on it, so the parent dismisses it themselves. */
export type ToastAction = { label: string; onClick: () => void };
/** `outlivesVisit`: the message names nothing from the account/child visit a
 *  ToastScope retires (the account was deleted, a link moved, the child just
 *  added and now shown), so the retirement keeps it and an old callback may
 *  still raise it. It never carries an action: an action belongs to a visit. */
export type ToastOptions = { outlivesVisit?: boolean };
type Toast = { id: number; type: ToastType; message: string; action?: ToastAction; outlivesVisit?: boolean };

type ToastContextValue = {
  toast: (message: string, type?: ToastType, action?: ToastAction, options?: ToastOptions) => void;
  retire: () => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

// TODO(m5): gate toast motion on prefers-reduced-motion
const STYLES: Record<ToastType, { border: string; icon: React.ReactNode }> = {
  success: { border: "rgba(52,178,119,0.40)", icon: <Icon name="check_circle" size={16} style={{ color: "var(--arbor-clay-deep)" }} /> },
  error: { border: "rgba(214,86,111,0.40)", icon: <Icon name="warning" size={16} style={{ color: "var(--arbor-danger)" }} /> },
  info: { border: "rgba(63,140,201,0.40)", icon: <Icon name="info" size={16} style={{ color: "var(--arbor-sky)" }} /> },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { t, uiLang } = useLanguage();
  // The layer is pinned with the logical `end-4`, so in Hebrew it sits top-LEFT.
  // A hardcoded +40 would slide it in from the right, across itself.
  const enterX = uiLang === "he" ? -40 : 40;
  const [toasts, setToasts] = useState<Toast[]>([]);
  // A toast callback belongs to the account/child visit that obtained it.
  // Retiring a visit clears visible AND queued text and rejects late retries.
  const lifetime = useRef(0);
  const [generation, setGeneration] = useState(0);

  // KID-LOCK (W0.9, LEAK 4): ToastProvider renders OUTSIDE Shell (App.tsx), so
  // its z-[80] container paints ABOVE the Kid Mode overlay (z-70) with a
  // tabbable dismiss button. Parent-register toast text must never paint over
  // the kid surface: while the gate is active, toast() queues instead of
  // rendering (all types — error toasts are parent-register too) and the
  // container is not mounted at all; the queue flushes on Kid Mode exit.
  const [kidLocked, setKidLocked] = useState(isKidModeActive);
  const queueRef = useRef<Toast[]>([]);
  useEffect(() => subscribeKidMode(setKidLocked), []);

  const retire = useCallback(() => {
    const next = ++lifetime.current;
    queueRef.current = queueRef.current.filter((q) => q.outlivesVisit);
    setToasts((t) => t.filter((x) => x.outlivesVisit));
    setGeneration(next);
  }, []);

  const remove = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const toast = useCallback(
    (message: string, type: ToastType = "info", action?: ToastAction, options?: ToastOptions) => {
      const outlivesVisit = options?.outlivesVisit === true && !action;
      if (!outlivesVisit && lifetime.current !== generation) return;
      const id = Date.now() + Math.random();
      const item: Toast = outlivesVisit ? { id, type, message, outlivesVisit } : { id, type, message, action };
      if (isKidModeActive()) {
        queueRef.current.push(item);
        return;
      }
      setToasts((t) => [...t, item]);
      if (!item.action) setTimeout(() => remove(id), 4000);
    },
    [remove, generation]
  );

  // Flush the queued toasts once Kid Mode exits (parent is back in control).
  useEffect(() => {
    if (lifetime.current !== generation) return;
    if (kidLocked || queueRef.current.length === 0) return;
    const queued = queueRef.current;
    queueRef.current = [];
    setToasts((t) => [...t, ...queued]);
    for (const q of queued) if (!q.action) setTimeout(() => remove(q.id), 4000);
  }, [kidLocked, remove, generation]);

  return (
    <ToastContext.Provider value={{ toast, retire }}>
      {children}
      {/* Portalled to body and exempted from the dialog shield: rendered inside
          #root it inherits inert/aria-hidden whenever any dialog is open, which
          silences exactly the toasts dialogs raise (deletion done, gate blocked,
          avatar errors) and makes their dismiss button unclickable. */}
      {!kidLocked && (
      typeof document === "undefined" ? null : createPortal(
      <div role="status" aria-live="polite" data-dialog-shield-exempt
        data-toast-layer=""
        className="fixed end-4 z-[80] arbor-app flex flex-col gap-2 w-[min(92vw,340px)]"
        // CR-09: `top-4` put the layer under the notch/status bar on a phone.
        style={{ top: "calc(env(safe-area-inset-top) + 1rem)" }}>
        <AnimatePresence key={generation}>
          {toasts.map((tc) => (
            <motion.div
              key={tc.id}
              initial={{ opacity: 0, x: enterX }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: enterX }}
              className="border rounded-2xl px-4 py-3 shadow-2xl flex items-start gap-3 text-sm"
              style={{
                background: "var(--arbor-paper-elevated)",
                borderColor: STYLES[tc.type].border,
                color: "var(--arbor-ink)",
              }}
            >
              {STYLES[tc.type].icon}
              <div className="flex-1 min-w-0">
                <span className="block leading-snug" style={{ color: "var(--arbor-ink)" }}>{tc.message}</span>
                {tc.action && (
                  <button
                    onClick={() => { if (lifetime.current === generation) tc.action?.onClick(); remove(tc.id); }}
                    className="touch-target inline-flex items-center mt-1 -ms-1 px-1 text-[13px] font-bold underline"
                    style={{ color: "var(--arbor-clay-deep)" }}
                  >
                    {tc.action.label}
                  </button>
                )}
              </div>
              {/* touch-target gives the real 44px box: the icon alone is 14px.
                  The `arbor-app` class on the layer above scopes this button's
                  dismiss colour and focus ring, which never matched before
                  because the toast layer has always sat above Shell. */}
              <button onClick={() => remove(tc.id)} className="touch-target arbor-toast-dismiss -me-1.5" aria-label={t("aria.dismiss")}>
                <Icon name="close" size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>, document.body)
      )}
    </ToastContext.Provider>
  );
}

const useToastScopeEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/** Inside the authenticated ProfileProvider, outside its child screens.
 * Clear before paint on child/account changes and when authentication unmounts
 * the family. Remounting AnimatePresence prevents an outgoing private message
 * from surviving as an exit animation. No application subtree is remounted. */
export function ToastScope({ scopeKey, children }: { scopeKey: string; children: React.ReactNode }) {
  const context = useContext(ToastContext);
  if (!context) throw new Error("ToastScope must be used within a ToastProvider");
  const { retire } = context;
  useToastScopeEffect(() => { retire(); return retire; }, [scopeKey, retire]);
  return <>{children}</>;
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a ToastProvider");
  return ctx;
}

/** Optional variant for controls that must stay renderable OUTSIDE the
 *  provider (e.g. `SpeakButton`, which is context-free by design): returns
 *  null instead of throwing, so callers degrade gracefully in tests. */
export function useToastOptional(): ToastContextValue | null {
  return useContext(ToastContext);
}
