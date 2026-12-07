/**
 * KS-Studio §2–4: the sitting's child-register chrome.
 *  - KidHandover: "Hello, from Sprout" — once per sitting, before the valley. Sprout, "Hi <name>!",
 *    "I'm Sprout. Shall we play?", Let's go!, and ONE caption card for the grown-up naming the way
 *    back (the leaf in the corner, then a sum or the PIN — the same control as the HUD).
 *  - KidSessionSun: the HUD's time. A sun that shrinks instead of a countdown: never a digit; its
 *    accessible name says roughly how much is left in words. Reduced motion steps it in quarters.
 *  - KidGoodbye: "Sprout is getting sleepy. Bye, <name>!" when the time is up; the grown-up gate
 *    rises over it as a sheet from the foot (ParentChallenge placement="sheet"), so Sprout's goodbye
 *    stays in view above it. The view underneath stays mounted, so an unsaved build is
 *    still there if the grown-up dismisses the gate.
 * The clock (useKidSessionClock) counts active time only: a hidden page pauses it.
 */
import { useEffect, useRef, useState } from "react";
import { ArborMascot } from "../ui/ArborMascot";
import { HoldExitButton } from "./HoldExitButton";
import { ParentChallenge } from "./ParentChallenge";
import { kidSay } from "./audio/kidAudio";
import { currentKidSession, pauseKidClock, resumeKidClock, subscribeKidSession, sunStep, sunWords, timeLeft, type KidSession } from "./kidSession";
import { kidSessionCopy } from "./kidSessionCopy";
import { trackKsSessionGoodbye } from "../../lib/arborEvents";
import "./kidSession.css";

function useReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [on, setOn] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = typeof window !== "undefined" ? window.matchMedia?.(query) : undefined;
    if (!mq) return;
    const sync = () => setOn(mq.matches);
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  return on;
}

/** The sitting and how much of it is left (null = open-ended). A hidden page pauses the clock. */
export function useKidSessionClock(open: boolean): { session: KidSession | null; left: number | null; done: boolean } {
  const [session, setSession] = useState<KidSession | null>(() => (open ? currentKidSession() : null));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const sync = () => setSession(open ? currentKidSession() : null);
    sync();
    return subscribeKidSession(sync);
  }, [open]);
  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") pauseKidClock();
      else resumeKidClock();
      setNow(Date.now());
    };
    document.addEventListener("visibilitychange", onVisibility);
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => { document.removeEventListener("visibilitychange", onVisibility); clearInterval(id); };
  }, [open]);
  const left = session ? timeLeft(session, now) : null;
  return { session, left, done: left === 0 };
}

/** A sun that shrinks instead of a countdown (KS-Studio §3). */
export function KidSessionSun({ left, lang }: { left: number; lang: "en" | "he" }) {
  const reduced = useReducedMotion();
  const step = sunStep(left, reduced);
  const words = kidSessionCopy(lang).sun[sunWords(left)];
  // The disc's area follows the time left; the rays stay, so even "a little" is still a sun.
  const r = 6 + 10 * Math.sqrt(step);
  return (
    <span className="kid-sun" role="img" aria-label={words} title={words} data-kid-sun={step.toFixed(2)}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle className="kid-sun__glow" cx="24" cy="24" r="21" />
        <circle className="kid-sun__disc" cx="24" cy="24" r={r} />
      </svg>
    </span>
  );
}

/** The one-time hand-over (KS-Studio §2). */
export function KidHandover({ childId, name, lang, onGo }: { childId: string; name: string | null; lang: "en" | "he"; onGo: () => void }) {
  const copy = kidSessionCopy(lang).handover;
  const said = useRef(false);
  useEffect(() => {
    if (said.current) return;
    said.current = true;
    kidSay(childId, [copy.hi(name), copy.sprout], lang);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per hand-over
  return (
    <section className="kid-handover" data-kid-handover="" dir={lang === "he" ? "rtl" : "ltr"} aria-labelledby="kid-handover-hi">
      <div className="kid-handover__stage">
        <ArborMascot size={170} mood="wave" animate={false} />
        <h1 id="kid-handover-hi"><bdi>{copy.hi(name)}</bdi></h1>
        <p>{copy.sprout}</p>
        <button type="button" className="studio-v2__action-button kid-handover__go" data-kid-handover-go="" onClick={onGo}>{copy.go}</button>
      </div>
      <aside className="kid-handover__grown-up" data-kid-handover-grown-up="">
        <b>{copy.grownUpTitle}</b>
        <span>{copy.grownUp}</span>
      </aside>
    </section>
  );
}

/** Sprout's goodbye, then the grown-up gate (KS-Studio §4). */
export function KidGoodbye({ childId, name, lang, onExit }: { childId: string; name: string | null; lang: "en" | "he"; onExit: () => void }) {
  const copy = kidSessionCopy(lang).goodbye;
  const rootRef = useRef<HTMLElement | null>(null);
  const [gate, setGate] = useState(false);
  useEffect(() => {
    kidSay(childId, [copy.sleepy, copy.bye(name)], lang);
    // A2-01: child-side, content-free: only the minutes the parent planned (the kid gate tags it).
    trackKsSessionGoodbye(currentKidSession()?.minutes ?? null);
    // The gate rises over the goodbye a moment later, so the child sees Sprout say bye first.
    const id = setTimeout(() => setGate(true), 1_800);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per goodbye
  return (
    <section ref={rootRef} className="kid-goodbye" data-kid-goodbye="" data-kid-goodbye-gate={gate ? "" : undefined} dir={lang === "he" ? "rtl" : "ltr"} aria-live="polite">
      <div className="kid-goodbye__leaf"><HoldExitButton onExit={onExit} /></div>
      <div className="kid-goodbye__stage">
        <ArborMascot size={120} mood="calm" animate={false} />
        <h1>{copy.sleepy}</h1>
        <p><bdi>{copy.bye(name)}</bdi></p>
        <p className="kid-goodbye__waiting">{copy.waiting}</p>
      </div>
      {gate && (
        <ParentChallenge
          portalRoot={rootRef.current?.closest<HTMLElement>('[data-kid-mode-layer="true"], .arbor-play') ?? undefined}
          placement="sheet"
          onSuccess={() => { setGate(false); onExit(); }}
          onDismiss={() => setGate(false)}
        />
      )}
    </section>
  );
}
