/**
 * H24 (KS-Studio §2–§4) — the child's side of a Kids Studio session, kid register.
 *
 *  - KidsStudioHello: "Hi {name}! I'm Sprout. Shall we play?" and one big
 *    "Let's go!"; under it, once, the grown-up's note on how to come back.
 *  - KidsStudioMap: "Where to?" — only the worlds the parent opened, as islands
 *    on a path. No locks, no stars, no digits. The grown-up leaf is in the corner.
 *  - StudioSun: a sun that shrinks instead of a countdown (role img, no number).
 *  - KidsStudioGoodbye: "Sprout is getting sleepy. Bye, {name}! See you next
 *    time." Nothing else to tap but the grown-up gate.
 *
 * No microphone, no camera, no network, no write: the views read the session
 * (lib/kidsStudioSession) and the child's first name only.
 */
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { useLanguage } from "../../context/LanguageContext";
import { readStudioSession, sessionOver, subscribeStudioSession, sunFraction, type KidsStudioSession, type KidsStudioWorldId } from "../../lib/kidsStudioSession";
import { HoldExitButton } from "./HoldExitButton";
import { studioCopy } from "./studioV2/studioCopy";
import { KID_WORLDS } from "./kidWorlds";
import { KIDS_STUDIO_WORLD_MARK } from "./KidsStudioSheet";
import { kidsStudioCopy } from "./kidsStudioCopy";
import "./kidsStudioSession.css";

/**
 * H24: Sprout as KS-Studio draws him for a Kids Studio session — the green
 * sprout with two leaves and rosy cheeks, ported from the board's own SVG
 * (viewBox 120). Decorative: the heading beside it says who is speaking.
 * Illustration colours live in the drawing (as in ui/ArborMascot), never in
 * a kid stylesheet.
 */
export function KidsStudioSprout({ size }: { size: number }) {
  return (
    <svg className="ks-sprout" width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" focusable="false" data-kids-studio-sprout="">
      <ellipse cx="60" cy="74" rx="34" ry="30" fill="#7fd1a8" />
      <path d="M60 46c-4-16 6-28 22-30-2 16-10 26-22 30z" fill="#3aa877" />
      <path d="M58 46c-2-12-12-20-26-20 2 12 12 20 26 20z" fill="#5cc28e" />
      <circle cx="48" cy="72" r="5" fill="#14225a" />
      <circle cx="72" cy="72" r="5" fill="#14225a" />
      <path d="M50 86c6 6 14 6 20 0" stroke="#14225a" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="40" cy="82" r="5" fill="#ffb3a7" opacity=".7" />
      <circle cx="80" cy="82" r="5" fill="#ffb3a7" opacity=".7" />
    </svg>
  );
}

/** The live session (null when Kid Mode was opened by any other door). */
export function useStudioSession(): KidsStudioSession | null {
  return useSyncExternalStore(subscribeStudioSession, readStudioSession, readStudioSession);
}

/** A slow clock for the sun: it moves every few seconds, never per frame. */
export function useSessionClock(session: KidsStudioSession | null, stepMs = 5_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!session) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), stepMs);
    return () => window.clearInterval(id);
  }, [session?.startedAt, stepMs]);
  return now;
}

/** True once the session's time is up (re-read on every clock step). */
export function useSessionOver(session: KidsStudioSession | null): { over: boolean; now: number } {
  const now = useSessionClock(session);
  return { over: !!session && sessionOver(session, now), now };
}

/** The sun: a disc whose lit slice shrinks as the time runs. No number, ever. */
export function StudioSun({ fraction, label, size = 48 }: { fraction: number; label: string; size?: number }) {
  const f = Math.max(0, Math.min(1, fraction));
  const r = 20;
  // The lit slice, clockwise from the top (an SVG arc; a full disc at 1).
  const angle = f * 2 * Math.PI;
  const x = 24 + r * Math.sin(angle);
  const y = 24 - r * Math.cos(angle);
  const large = f > 0.5 ? 1 : 0;
  return (
    <svg className="ks-sun" width={size} height={size} viewBox="0 0 48 48" role="img" aria-label={label} data-kids-studio-sun={f.toFixed(2)}>
      <circle cx="24" cy="24" r={r} fill="var(--ks-sun-sky)" />
      {f >= 0.999 ? <circle cx="24" cy="24" r={r} fill="var(--ks-sun)" /> : f > 0.001 ? <path d={`M24 24 L24 ${24 - r} A${r} ${r} 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`} fill="var(--ks-sun)" /> : null}
      <circle cx="24" cy="24" r={r} fill="none" stroke="var(--arbor-paper-elevated)" strokeWidth="3" />
    </svg>
  );
}

export function KidsStudioHello({ name, onGo }: { name: string; onGo: () => void }) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = kidsStudioCopy(lang).kid;
  return (
    <section className="ks-kid ks-hello" data-kids-studio-hello="" dir={lang === "he" ? "rtl" : "ltr"}>
      <KidsStudioSprout size={170} />
      <p className="ks-hello-title" role="heading" aria-level={1}><bdi>{copy.hello(name)}</bdi></p>
      <p className="ks-hello-sub">{copy.shallWe}</p>
      <button type="button" className="ks-go" data-kids-studio-go="" onClick={onGo}>{copy.go}</button>
      <aside className="ks-grownup" data-kids-studio-grownup="">
        <span className="ks-grownup-title">{copy.grownUpTitle}</span>
        <span className="ks-grownup-line">{copy.grownUpLine}</span>
      </aside>
    </section>
  );
}

/** Island places on the path, by position (start-relative, so Hebrew mirrors). */
const ISLANDS = [{ top: "18%", start: "8%" }, { top: "44%", start: "50%" }, { top: "66%", start: "10%" }, { top: "30%", start: "56%" }, { top: "80%", start: "52%" }, { top: "54%", start: "4%" }, { top: "8%", start: "50%" }, { top: "88%", start: "16%" }] as const;

export function KidsStudioMap({ session, now, onOpen, onExit }: { session: KidsStudioSession; now: number; onOpen: (id: KidsStudioWorldId) => void; onExit: () => void }) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = kidsStudioCopy(lang).kid;
  // The island carries the name the game's own card shows the child.
  const studio = studioCopy(lang);
  const { t } = useLanguage();
  // The world's kid name (Story Quest, Hero Pose, Beat Keeper); a tile the next
  // Studio games renamed (Mind Vault, Pattern Power) takes the name its card shows.
  const islandName = (id: KidsStudioWorldId) => {
    const world = KID_WORLDS.find((w) => w.worldId === id);
    const renamed = (id === "memory" || id === "pattern") && studio.activities[id].title !== (world ? t(world.nameKey) : "");
    return world && !renamed ? t(world.nameKey) : studio.activities[id].title;
  };
  return (
    <section className="ks-kid ks-map" data-kids-studio-map="" dir={lang === "he" ? "rtl" : "ltr"}>
      <header className="ks-map-head">
        <span className="ks-map-sprout"><KidsStudioSprout size={44} /></span>
        <p className="ks-map-title" role="heading" aria-level={1}>{copy.whereTo}</p>
        <StudioSun fraction={sunFraction(session, now)} label={copy.sunLabel} />
      </header>
      <svg className="ks-map-path" viewBox="0 0 370 560" preserveAspectRatio="none" aria-hidden="true"><path d="M90 90 C 220 120, 260 200, 260 250 S 120 360, 110 430" /></svg>
      <nav className="ks-islands" aria-label={copy.whereTo}>
        {session.worlds.map((id, i) => {
          const mark = KIDS_STUDIO_WORLD_MARK[id];
          const place = ISLANDS[i % ISLANDS.length];
          return (
            <button key={id} type="button" className="ks-island" data-kids-studio-island={id} style={{ insetBlockStart: place.top, insetInlineStart: place.start }} onClick={() => onOpen(id)}>
              <span className={`ks-island-disc tone-${mark.tone}`} aria-hidden="true"><mark.Icon size={44} strokeWidth={2} /></span>
              <b>{islandName(id)}</b>
            </button>
          );
        })}
      </nav>
      <div className="ks-map-exit"><HoldExitButton onExit={onExit} /></div>
    </section>
  );
}

export function KidsStudioGoodbye({ name, onExit }: { name: string; onExit: () => void }) {
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = kidsStudioCopy(lang).kid;
  return (
    <section className="ks-kid ks-bye" data-kids-studio-goodbye="" dir={lang === "he" ? "rtl" : "ltr"} aria-live="polite">
      <KidsStudioSprout size={110} />
      <p className="ks-bye-title" role="heading" aria-level={1}>{copy.sleepy}</p>
      <p className="ks-bye-sub"><bdi>{copy.bye(name)}</bdi> {copy.seeYou}</p>
      <div className="ks-bye-gate" data-kids-studio-gate="">
        <span className="ks-bye-handle" aria-hidden="true" />
        <span className="ks-bye-gate-title">{copy.gateTitle}</span>
        <HoldExitButton onExit={onExit} />
        <p className="ks-bye-gate-line">{copy.gateLine}</p>
      </div>
    </section>
  );
}
