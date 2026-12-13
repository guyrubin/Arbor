import React, { useEffect, useState } from "react";
import { Ban, Clock, Gamepad2, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { kidModeOpenFor } from "../../lib/age/playGate";
import { formatChildAge } from "../../lib/age/format";
import { useProfileOptional } from "../../context/ProfileContext";
import { STUDIO3_PORTALS, type Studio3RoomId } from "../../lib/studio3Art";
import { studio3Copy } from "./studioV2/studio3/studio3Copy";
import { KID_SESSION_DEFAULT_MINUTES, KID_SESSION_MINUTES, isYoungBand, openRooms, planKidSession, plannedKidSession, roomsForChild, type KidSessionMinutes } from "./kidSession";
import { studio3FlagOn } from "./studioV2/studio3/studio3Flag";
import { chooseFamilyIdea, familyIdeaForRooms, type FamilyIdeaId } from "./studioFamilyIdea";
import { FamilyIdeaPicker } from "./FamilyIdeaViews";
import { kidSessionCopy } from "./kidSessionCopy";
import { genderedKey } from "../../lib/today/fromRecord";
import { KIDS_STUDIO_OPEN_EVENT, type KidsStudioRequest } from "../../lib/kidsStudioBus";
import { lastKidsStudioMinutes } from "../../lib/kidsStudioMinutes";
import { isKidModeActive } from "../../lib/kidModeGate";
import { trackPracticeStudioOpen } from "../../lib/kpiEvents";
import { requestOpenSettings } from "../layout/settingsBus";
import { useKidModeEntry } from "./useKidModeEntry";
import { readParentPin } from "./parentGate";
// The child's own hero (Sprout until there is one): a kid surface never shows an initials disc.
import { HeroAvatar } from "../ui/HeroAvatar";
import { Icon } from "../ui/Icon";
import { Modal } from "../ui/Modal";
import { Sheet, useCompactSurface } from "../ui/Sheet";
import type { ChildProfile } from "../../types";
import "./kidsStudioSheet.css";

const KidsGamePreview = React.lazy(() => import("./KidsGamePreview"));

type T = (key: string, vars?: Record<string, string | number>) => string;

const firstName = (child: ChildProfile, t: T) => child.name?.trim().split(/\s+/)[0] || t("companion.together-view.your-child");

/**
 * H13 + H24 (KS-Studio §1, "Who, what and how long") — the ONE Kids Studio sheet. Both doors
 * open it: the Kids Studio button at the top right of every adult screen, and Together › Play's
 * "Start playing". It sets the sitting (kidSession): who plays (a sibling under three is shown
 * greyed "from age 3", never offered), which places are open today (only the places the
 * child's age opens; at least one stays on), and for how long (10 / 15 / 20 min, default 15),
 * then says what happens and hands over ("Hand the phone to <name>").
 *
 * D7: "Microphone off" is NOT claimed here until it is verified across every world; the list
 * promises only what is true today (no ads, no purchases, no links out; back only through the
 * gate). Exported so the body renders in a static test.
 */
export function KidsStudioSheetBody({
  child,
  t,
  lang,
  pinSet,
  onStart,
  onSetPin,
  step,
  profiles,
  onPickChild,
  minutes = KID_SESSION_DEFAULT_MINUTES,
  onMinutes,
  rooms,
  onRooms,
  idea = null,
  onIdea,
}: {
  child: ChildProfile;
  t: T;
  lang: "en" | "he";
  pinSet: boolean;
  onStart: () => void;
  onSetPin: () => void;
  step?: React.ReactNode;
  /** Every child of the family (the active one included); without it, only the active child. */
  profiles?: readonly ChildProfile[];
  onPickChild?: (id: string) => void;
  minutes?: KidSessionMinutes;
  onMinutes?: (m: KidSessionMinutes) => void;
  /** The places switched on; null/undefined = every place the age opens. */
  rooms?: readonly Studio3RoomId[] | null;
  onRooms?: (rooms: Studio3RoomId[]) => void;
  idea?: FamilyIdeaId | null;
  onIdea?: (choice: FamilyIdeaId | null) => void;
}) {
  const [preview, setPreview] = useState(false);
  const previewLabel = t("kidsStudio.preview.title");
  const copy = kidSessionCopy(lang);
  const kidRooms = studio3Copy(lang).rooms;
  const name = firstName(child, t);
  const available = kidModeOpenFor(child);
  const family = profiles?.length ? profiles : [child];
  const ageRooms = roomsForChild(child, lang);
  const on = rooms ? ageRooms.filter((r) => rooms.includes(r)) : ageRooms;
  const toggle = (room: Studio3RoomId) => {
    const next = on.includes(room) ? on.filter((r) => r !== room) : ageRooms.filter((r) => r === room || on.includes(r));
    if (!next.length) return; // at least one place stays open
    if (idea && !familyIdeaForRooms(idea, next, lang)) onIdea?.(null);
    onRooms?.(next);
  };
  return (
    <div className="ks-sheet" data-testid="kids-studio-sheet" dir={lang === "he" ? "rtl" : "ltr"}>
      <h3 className="ks-h">{t("kidsStudio.sheet.who")}</h3>
      <div className="ks-who" data-testid="kids-studio-who" role="radiogroup" aria-label={t("kidsStudio.sheet.who")}>
        {family.map((p) => {
          const pName = firstName(p, t);
          const open = kidModeOpenFor(p);
          const active = p.id === child.id;
          const age = formatChildAge(p, t);
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={!open && !active}
              className="ks-kid"
              data-active={active || undefined}
              data-from-three={!open || undefined}
              onClick={() => { if (open && !active) onPickChild?.(p.id); }}
            >
              {active && open && <HeroAvatar size={28} decorative animate={false} badge={false} />}
              <bdi dir="auto" className="ks-who-name">{open ? (age ? `${pName}, ${age}` : pName) : copy.sheet.fromThree(pName)}</bdi>
            </button>
          );
        })}
      </div>
      <button type="button" className="ks-pin" data-testid="kids-studio-preview" aria-haspopup="dialog" onClick={() => setPreview(true)}>
        <Gamepad2 size={20} aria-hidden="true" />{previewLabel}
      </button>
      {preview && <Modal open onClose={() => setPreview(false)} title={previewLabel} maxWidth="max-w-3xl">
        <React.Suspense fallback={<p role="status">{t("aria.loading")}</p>}>
          <KidsGamePreview lang={lang} onClose={() => setPreview(false)} />
        </React.Suspense>
      </Modal>}
      {available ? (
        <>
          <p className="ks-line">{copy.sheet.openToday(name)}</p>
          <ul className="ks-rooms" data-testid="kids-studio-rooms">
            {ageRooms.map((room) => {
              const isOn = on.includes(room);
              const portal = STUDIO3_PORTALS[room];
              return (
                <li key={room} className="ks-room" data-room={room}>
                  <span className="ks-room-art" aria-hidden="true"><img src={portal.src} alt="" draggable={false} decoding="async" loading="lazy" style={{ objectPosition: portal.position }} /></span>
                  <span className="ks-room-text"><b>{kidRooms[room].title}</b><span>{copy.sheet.rooms[room]}</span></span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isOn}
                    aria-label={copy.sheet.roomOnAria(kidRooms[room].title)}
                    className="ks-switch"
                    data-kids-studio-room={room}
                    disabled={isOn && on.length === 1}
                    onClick={() => toggle(room)}
                  ><span aria-hidden="true" /></button>
                </li>
              );
            })}
          </ul>
          {isYoungBand(child) && <p className="ks-age-note" data-ks-age-note="">
            {lang === "he"
              ? `${kidRooms.sound.title} ו${kidRooms.trail.title} יכולים להופיע מגיל 6, כשיש בהם פעילויות מתאימות.`
              : `${kidRooms.sound.title} and ${kidRooms.trail.title} can appear from age 6 when activities fit.`}
          </p>}
          <div className="ks-time" role="radiogroup" aria-label={copy.sheet.forLabel} data-testid="kids-studio-minutes">
            <span className="ks-time-label">{copy.sheet.forLabel}</span>
            {KID_SESSION_MINUTES.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={m === minutes} className="ks-chip" data-kids-studio-minutes={m} onClick={() => onMinutes?.(m)}>{copy.sheet.minutes(m)}</button>
            ))}
          </div>
          {onIdea && <FamilyIdeaPicker rooms={on} lang={lang} choice={idea} onChange={onIdea} />}
          <div className="ks-gate" data-testid="kids-studio-gate">
            <span className="ks-eyebrow">{copy.sheet.whatHappens}</span>
            <ul className="ks-happens">
              <li><Clock size={18} aria-hidden="true" /><span><b>{copy.sheet.ends(minutes)}</b>{copy.sheet.endsRest}</span></li>
              <li><Ban size={18} aria-hidden="true" /><span><b>{copy.sheet.noAds}</b>{copy.sheet.noAdsRest}</span></li>
              <li><ShieldCheck size={18} aria-hidden="true" /><span><b>{copy.sheet.gate}</b>{copy.sheet.gateRest}</span></li>
            </ul>
          </div>
          {step}
          <div className="ks-actions">
            {!pinSet && (
              <button type="button" className="ks-pin" data-testid="kids-studio-pin" onClick={onSetPin}>
                <Icon name="lock" size={18} />{t("companion.together-view.set-a-pin")}
              </button>
            )}
            <button type="button" className="ks-start" data-testid="kids-studio-start" onClick={onStart}>
              {copy.sheet.handTo(name)}
            </button>
          </div>
        </>
      ) : (
        <p className="ks-line" data-testid="kids-studio-from-three" dir="auto">{t(genderedKey("elev.ages.practice.fromThree", child.gender), { name })}</p>
      )}
    </div>
  );
}

/** The sheet for the active child. Keyed on the child by its host, so a child switch closes it. */
export function KidsStudioSheet({ open, onClose, source, onPickChild }: { open: boolean; onClose: () => void; source: KidsStudioRequest["source"]; onPickChild?: (id: string) => void }) {
  const { childProfile } = useArbor();
  const profile = useProfileOptional();
  const { t, uiLang } = useLanguage();
  const { user, firebaseEnabled, loading } = useAuth();
  const scope = firebaseEnabled
    ? loading || !user ? null : JSON.stringify([user.uid, childProfile.id])
    : JSON.stringify(["local-sandbox", childProfile.id]);
  const lang = uiLang === "he" ? "he" : "en";
  // The sheet opens on the length the parent chose last time (15 until they choose).
  const [minutes, setMinutes] = useState<KidSessionMinutes>(() => lastKidsStudioMinutes());
  const [rooms, setRooms] = useState<Studio3RoomId[] | null>(null);
  const [picked, setPicked] = useState<{ scope: string; id: FamilyIdeaId } | null>(null);
  const idea = picked && picked.scope === scope && studio3FlagOn() ? picked.id : null;
  useEffect(() => { if (picked && picked.scope !== scope) setPicked(null); }, [scope, picked]);
  // The hand-over closes the sheet just before Kid Mode opens (never before the
  // hero-first step, which renders inside it: useKidModeEntry's contract).
  const { request, step } = useKidModeEntry(() => {
    // Commit at the final handover only. Cancelling the hero step must not
    // prime a different door with this sitting's room choices or family cue.
    planKidSession({ childId: childProfile.id, minutes, rooms: openRooms(childProfile, rooms, lang) });
    const plan = plannedKidSession();
    if (plan) chooseFamilyIdea(plan.rooms, scope, idea);
    onClose();
  });
  const Surface = useCompactSurface() ? Sheet : Modal;
  return (
    <Surface open={open} onClose={onClose} title={t("kidsStudio.sheet.title")}>
      <KidsStudioSheetBody
        child={childProfile}
        t={t}
        lang={lang}
        pinSet={Boolean(readParentPin())}
        profiles={profile?.profiles}
        onPickChild={onPickChild}
        minutes={minutes}
        onMinutes={setMinutes}
        rooms={rooms}
        onRooms={setRooms}
        idea={idea}
        onIdea={scope && studio3FlagOn() ? (id) => setPicked(id ? { scope, id } : null) : undefined}
        onStart={() => {
          trackPracticeStudioOpen("kidmode", source === "together" ? "hero" : "kids-studio");
          request();
        }}
        onSetPin={() => { onClose(); requestOpenSettings({ focus: "pin" }); }}
        step={step}
      />
    </Surface>
  );
}

/**
 * The sheet's only host: Shell mounts it once (never while Kid Mode is open) and it
 * listens on the Kids Studio bus. A child switch or Kid Mode engaging closes it.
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
  // "Who is playing?" switches the active child from inside the sheet; the sheet follows it
  // (any other child switch still closes it).
  const pick = (id: string) => { setState({ childId: id, source: state.source }); profile?.setActiveChild(id); };
  return <KidsStudioSheet key={childProfile.id} open onClose={() => setState(null)} source={state.source} onPickChild={pick} />;
}
