import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Brain, Clock, Drum, Heart, MicOff, PersonStanding, Shapes, ShieldCheck, Smile, Type, type LucideIcon } from "lucide-react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { useProfileOptional } from "../../context/ProfileContext";
import { kidModeOpenFor } from "../../lib/age/playGate";
import { ageYearsOf } from "../../lib/age/forChild";
import { genderedKey } from "../../lib/today/fromRecord";
import { KIDS_STUDIO_OPEN_EVENT, type KidsStudioRequest } from "../../lib/kidsStudioBus";
import { isKidModeActive } from "../../lib/kidModeGate";
import { trackPracticeStudioOpen } from "../../lib/kpiEvents";
import {
  KIDS_STUDIO_DEFAULT_MINUTES, KIDS_STUDIO_MINUTES, defaultOpenWorlds, kidsStudioWorldsFor,
  type KidsStudioMinutes, type KidsStudioWorld, type KidsStudioWorldId,
} from "../../lib/kidsStudioSession";
import { requestOpenSettings } from "../layout/settingsBus";
import { useKidModeEntry } from "./useKidModeEntry";
import { readParentPin } from "./parentGate";
import { KID_WORLDS } from "./kidWorlds";
import { kidsStudioCopy } from "./kidsStudioCopy";
// The child's own hero (Sprout until there is one): a kid surface never shows an initials disc.
import { HeroAvatar } from "../ui/HeroAvatar";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import type { ChildProfile } from "../../types";
import "./kidsStudioSheet.css";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** H24: each world's mark and wash on the sheet (and on the child's map). */
export const KIDS_STUDIO_WORLD_MARK: Record<KidsStudioWorldId, { Icon: LucideIcon; tone: string }> = {
  adventures: { Icon: BookOpen, tone: "peach" },
  pose: { Icon: PersonStanding, tone: "sky" },
  beat: { Icon: Drum, tone: "clay" },
  memory: { Icon: Brain, tone: "lav" },
  feelings: { Icon: Heart, tone: "pink" },
  mimic: { Icon: Smile, tone: "yellow" },
  pattern: { Icon: Shapes, tone: "green" },
  reading: { Icon: Type, tone: "peach" },
};

/** The parent's name for a world (the Practice door's name: Story Quest, Hero Pose, Beat Keeper…). */
export function kidsStudioWorldName(id: string, t: T): string {
  const w = KID_WORLDS.find((x) => x.worldId === id);
  return w ? t(w.doorNameKey) : id;
}

const firstName = (child: Pick<ChildProfile, "name">, t: T) => child.name?.trim().split(/\s+/)[0] || t("companion.together-view.your-child");

/**
 * H24 (Arbor 2.0, KS-Studio §1) — the ONE Kids Studio sheet, opened by the Kids
 * Studio button at the top right of every adult screen and by Together's second
 * door. Who is playing (every child; under three shown, never selectable), what
 * is open today (the worlds made for the child's band and language, each with
 * what it counts), for how long (10 / 15 / 20 min), what happens (Sprout's
 * goodbye and a shrinking sun, microphone off with no ads or links out, the
 * grown-up gate), and one filled button: "Hand the phone to {name}". Under three
 * the gendered from-3 line stands in for the choices (B-PLAY-24).
 *
 * Exported so the body renders in a static test.
 */
export function KidsStudioSheetBody({
  child,
  childrenList,
  t,
  lang,
  pinSet,
  worlds,
  open,
  minutes,
  onToggle,
  onMinutes,
  onPickChild,
  onStart,
  onSetPin,
  step,
}: {
  child: ChildProfile;
  childrenList?: readonly ChildProfile[];
  t: T;
  lang: "en" | "he";
  pinSet: boolean;
  worlds?: readonly KidsStudioWorld[];
  open?: readonly KidsStudioWorldId[];
  minutes?: KidsStudioMinutes;
  onToggle?: (id: KidsStudioWorldId) => void;
  onMinutes?: (m: KidsStudioMinutes) => void;
  onPickChild?: (id: string) => void;
  onStart: () => void;
  onSetPin: () => void;
  step?: React.ReactNode;
}) {
  const copy = kidsStudioCopy(lang);
  const name = firstName(child, t);
  const available = kidModeOpenFor(child);
  const list = worlds ?? kidsStudioWorldsFor(child, lang);
  const opened = open ?? defaultOpenWorlds(list);
  const span = minutes ?? KIDS_STUDIO_DEFAULT_MINUTES;
  const kids = childrenList && childrenList.length ? childrenList : [child];
  const years = ageYearsOf(child);
  const canStart = available && opened.length > 0;
  return (
    <div className="ks-sheet" data-testid="kids-studio-sheet" dir={lang === "he" ? "rtl" : "ltr"}>
      <h3 className="ks-who-title">{copy.sheet.who}</h3>
      <div className="ks-who" data-testid="kids-studio-who" role="radiogroup" aria-label={copy.sheet.who}>
        {kids.map((k) => {
          const fits = kidModeOpenFor(k);
          const selected = k.id === child.id;
          const kName = firstName(k, t);
          // The board's chip: "Dylan, 3" (whole years).
          const age = ageYearsOf(k);
          if (!fits) {
            return (
              <span key={k.id} className="ks-chip is-off" data-kids-studio-child={k.id} aria-disabled="true">
                <bdi dir="auto">{copy.sheet.fromThree(kName)}</bdi>
              </span>
            );
          }
          return (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`ks-chip${selected ? " is-on" : ""}`}
              data-kids-studio-child={k.id}
              onClick={() => { if (!selected) onPickChild?.(k.id); }}
            >
              {selected && <span className="ks-chip-face" aria-hidden="true"><HeroAvatar size={30} decorative animate={false} badge={false} /></span>}
              <bdi dir="auto">{age ? `${kName}, ${age}` : kName}</bdi>
            </button>
          );
        })}
      </div>
      {available ? (
        <>
          <p className="ks-line" data-testid="kids-studio-open-line">{copy.sheet.open(years)}</p>
          <ul className="ks-worlds" data-testid="kids-studio-worlds">
            {list.map((w) => {
              const on = opened.includes(w.id);
              const mark = KIDS_STUDIO_WORLD_MARK[w.id];
              const label = kidsStudioWorldName(w.id, t);
              return (
                <li key={w.id}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    className="ks-world"
                    data-kids-studio-world={w.id}
                    onClick={() => onToggle?.(w.id)}
                  >
                    <span className={`ks-world-mark tone-${mark.tone}`} aria-hidden="true"><mark.Icon size={22} strokeWidth={2} /></span>
                    <span className="ks-world-text">
                      <b>{label}</b>
                      <span>{copy.sheet.whatFor(w.id, child.gender)} · {copy.sheet.counted(w.unit)}</span>
                    </span>
                    <span className={`ks-switch${on ? " is-on" : ""}`} aria-hidden="true"><i /></span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="ks-for" role="radiogroup" aria-label={copy.sheet.forLabel} data-testid="kids-studio-minutes">
            <span className="ks-for-label">{copy.sheet.forLabel}</span>
            {KIDS_STUDIO_MINUTES.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={m === span} className={`ks-min${m === span ? " is-on" : ""}`} data-kids-studio-minutes={m} onClick={() => onMinutes?.(m)}>
                {copy.sheet.minutes(m)}
              </button>
            ))}
          </div>
          <div className="ks-rules" data-testid="kids-studio-gate">
            <span className="ks-rules-title">{copy.sheet.whatHappens}</span>
            <p><Clock size={18} aria-hidden="true" /><span><b>{copy.sheet.ends(span)}</b>{copy.sheet.endsSub}</span></p>
            <p data-testid="kids-studio-no-mic"><MicOff size={18} aria-hidden="true" /><span><b>{copy.sheet.micOff}</b>{copy.sheet.micOffSub}</span></p>
            <p><ShieldCheck size={18} aria-hidden="true" /><span><b>{copy.sheet.gate}</b>{copy.sheet.gateSub}</span></p>
          </div>
          {/* Polish 2 Dec (KS-Studio §1): the board's footnote under what happens. */}
          <p className="ks-note" data-testid="kids-studio-same-sheet">{copy.sheet.sameSheet}</p>
          {!canStart && <p className="ks-line" role="status">{copy.sheet.noneOpen}</p>}
          <div className="ks-actions">
            <button type="button" className="ks-start" data-testid="kids-studio-start" disabled={!canStart} onClick={onStart}>
              <bdi dir="auto">{copy.sheet.handOver(name)}</bdi>
            </button>
            {!pinSet && (
              <button type="button" className="ks-pin" data-testid="kids-studio-pin" onClick={onSetPin} title={copy.sheet.pinHint}>
                <Icon name="lock" size={18} />{copy.sheet.setPin}
              </button>
            )}
          </div>
          {step}
        </>
      ) : (
        <p className="ks-line" data-testid="kids-studio-from-three" dir="auto">{t(genderedKey("elev.ages.practice.fromThree", child.gender), { name })}</p>
      )}
    </div>
  );
}

/** The sheet for the active child. Keyed on the child by its host. */
export function KidsStudioSheet({ open, onClose, source, onPickChild }: { open: boolean; onClose: () => void; source: KidsStudioRequest["source"]; onPickChild: (id: string) => void }) {
  const { childProfile } = useArbor();
  const profile = useProfileOptional();
  const { t, uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const worlds = useMemo(() => kidsStudioWorldsFor(childProfile, lang), [childProfile, lang]);
  const [opened, setOpened] = useState<KidsStudioWorldId[]>(() => defaultOpenWorlds(worlds));
  const [minutes, setMinutes] = useState<KidsStudioMinutes>(KIDS_STUDIO_DEFAULT_MINUTES);
  // A language switch can narrow the list: keep only worlds still offered.
  useEffect(() => { setOpened((o) => o.filter((id) => worlds.some((w) => w.id === id))); }, [worlds]);
  // The hand-over closes the sheet just before Kid Mode opens (never before the
  // hero-first step, which renders inside it: useKidModeEntry's contract).
  const { request, step } = useKidModeEntry(onClose);
  const Surface = useCompactSurface() ? Sheet : Modal;
  const ordered = worlds.filter((w) => opened.includes(w.id)).map((w) => w.id);
  return (
    <Surface open={open} onClose={onClose} title={t("kidsStudio.sheet.title")}>
      <KidsStudioSheetBody
        child={childProfile}
        childrenList={profile?.profiles}
        t={t}
        lang={lang}
        pinSet={Boolean(readParentPin())}
        worlds={worlds}
        open={ordered}
        minutes={minutes}
        onToggle={(id) => setOpened((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]))}
        onMinutes={setMinutes}
        onPickChild={onPickChild}
        onStart={() => {
          if (!ordered.length) return;
          trackPracticeStudioOpen("kidmode", source === "together" ? "hero" : "kids-studio");
          request({ view: "home", studio: { worlds: ordered, minutes } });
        }}
        onSetPin={() => { onClose(); requestOpenSettings({ focus: "pin" }); }}
        step={step}
      />
    </Surface>
  );
}

/**
 * The sheet's only host: Shell mounts it once (never while Kid Mode is open) and it
 * listens on the Kids Studio bus. A child switch from the sheet's own chips keeps it
 * open on the new child; any other switch, or Kid Mode engaging, closes it.
 */
export default function KidsStudioSheetHost() {
  const { childProfile } = useArbor();
  const profile = useProfileOptional();
  const [state, setState] = useState<{ childId: string; source: KidsStudioRequest["source"] } | null>(null);
  useEffect(() => {
    const open = (event: Event) => {
      if (isKidModeActive()) return;
      const source = (event as CustomEvent<KidsStudioRequest>).detail?.source ?? "topbar";
      setState({ childId: childProfile.id, source });
    };
    window.addEventListener(KIDS_STUDIO_OPEN_EVENT, open);
    return () => window.removeEventListener(KIDS_STUDIO_OPEN_EVENT, open);
  }, [childProfile.id]);
  const shown = state !== null && state.childId === childProfile.id;
  if (!shown) return null;
  const pickChild = (id: string) => {
    if (!profile) return;
    setState((s) => (s ? { ...s, childId: id } : s));
    profile.setActiveChild(id);
  };
  return <KidsStudioSheet key={childProfile.id} open onClose={() => setState(null)} source={state.source} onPickChild={pickChild} />;
}
