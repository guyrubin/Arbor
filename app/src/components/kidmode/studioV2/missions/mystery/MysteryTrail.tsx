/** Valley Missions: "The Mystery of the Missing Sign" in the Mystery Trail room (mysteryMission.ts).
 *
 *  Two pieces Studio3Room draws for the trail only, sharing one session-local trip (mysteryStore):
 *   · MysteryTrailSpots, on the room's plate: the mission's entry marker at the top of the path
 *     (where the sign stood) and, on the look stage, the lit clue spots over existing trail props;
 *   · MysteryTrailPanel, over the room: Pep's card for the current stage, with a free exit always.
 *  A route launches its EXISTING activity through the room's own onActivity (the same door, origin
 *  and age gate as a Play pill); Back or the game's finish card returns to this room, where the
 *  card picks up at the next step. The story moves on whatever happened in the game: nothing is
 *  scored, counted, timed or saved. Off (missionsFlagOn, an age or route the pack does not let
 *  through), the trail is exactly its pre-missions room. */
import { useEffect, useState, type ReactNode } from "react";
import { Search, X, Volume2 } from "lucide-react";
import type { AgedChild } from "../../../../../lib/age/forChild";
import { STUDIO3_CAST } from "../../../../../lib/studio3Art";
import { useGameVoice } from "../../../game/useGameVoice";
import { studioCopy } from "../../studioCopy";
import type { StudioActivityId, StudioLanguage } from "../../studioCatalog";
import { STUDIO3_ROOMS } from "../../studio3/studio3Rooms";
import { missionsFlagOn } from "../missionsFlag";
import { MYSTERY_CLUES, MYSTERY_ROUTE_ACTIVITY, mysteryChoices, mysteryCluesDone, mysteryCopy, mysteryGo, mysteryNextFor, mysteryOffer, mysteryStart, type MysteryClue, type MysteryOffer, type MysteryRoute, type MysteryStageId, type MysteryState } from "./mysteryMission";
import { mysteryWrite, useMysteryTrip } from "./mysteryStore";
import { MysteryCluePicture } from "./MysteryCluePicture";
import { mysteryLookIn, mysteryNewTrip, mysteryNextClue, mysteryReplayCopy, mysteryReplayOffer, mysteryTripNumber, mysteryVariant, type MysteryVariant } from "./mysteryReplay";
import "./mysteryTrail.css";

/** Where the entry marker stands on the trail plate (% like a spot: x centre, y foot line): the
 *  top of the stone path, where the sign belongs, clear of the room's spots and corner bands. */
export const MYSTERY_ENTRY_AT = { x: 56, y: 37 } as const;

export interface MysteryTrailProps {
  child: (AgedChild & { id: string }) | null | undefined;
  lang: StudioLanguage;
}

/** The mission's offer for this child, or null (switch off, age or routes not let through). */
export function useMysteryOffer(child: MysteryTrailProps["child"], lang: StudioLanguage): MysteryOffer | null {
  if (!child || !missionsFlagOn()) return null;
  return mysteryOffer(child, lang);
}

/** This trip's replay variant (mysteryReplay.ts) and the offer in its suggested order, or nulls. */
export function useMysteryReplay(child: MysteryTrailProps["child"], lang: StudioLanguage, trip: MysteryState | null): { offer: MysteryOffer | null; variant: MysteryVariant | null } {
  const base = useMysteryOffer(child, lang);
  if (!base || !child) return { offer: null, variant: null };
  const variant = mysteryVariant(mysteryTripNumber(child.id), base);
  return { offer: mysteryReplayOffer(base, variant, trip), variant };
}

/** One voice at a time: whether Pep's card (MysteryTrailPanel) is up for this child. While it is,
 *  the room's own guide steps back (no bubble, no voice) so two characters never talk at once. */
export function useMysteryCardUp(child: MysteryTrailProps["child"], lang: StudioLanguage): boolean {
  const trip = useMysteryTrip(child?.id ?? "");
  const { offer } = useMysteryReplay(child, lang, trip);
  return !!(offer && child && trip);
}

const clueSpot = (key: MysteryClue) => STUDIO3_ROOMS.trail.find((s) => s.key === key);

export function MysteryTrailSpots({ child, lang }: MysteryTrailProps) {
  const trip = useMysteryTrip(child?.id ?? "");
  const { offer, variant } = useMysteryReplay(child, lang, trip);
  const [shake, setShake] = useState<{ key: MysteryClue; n: number } | null>(null);
  useEffect(() => {
    if (!shake) return;
    const id = setTimeout(() => setShake(null), 1100);
    return () => clearTimeout(id);
  }, [shake]);
  // Six (picture prompt): the next clue spot is brought into view on the panned plate, once each.
  const nextClue = variant?.picture && trip?.stage === "look" ? mysteryNextClue(trip, variant) : null;
  useEffect(() => {
    if (!nextClue || typeof document === "undefined") return;
    const el = document.querySelector<HTMLElement>(`[data-mystery-clue="${nextClue}"]`);
    const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView?.({ inline: "center", block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [nextClue]);
  if (!offer || !child || !variant) return null;
  const copy = mysteryCopy(lang);
  if (!trip) {
    return <button type="button" className="mys-entry" data-mystery-entry="" dir={lang === "he" ? "rtl" : "ltr"} aria-label={copy.title}
      style={{ left: `${MYSTERY_ENTRY_AT.x}%`, top: `${MYSTERY_ENTRY_AT.y}%` }} onClick={() => { mysteryNewTrip(child.id); mysteryWrite(mysteryStart(child.id, Date.now())); }}>
      <Search size={20} aria-hidden="true" /><span>{copy.entry}</span>
    </button>;
  }
  if (trip.stage !== "look") return null;
  return <>{variant.clues.map((key) => {
    const s = clueSpot(key);
    if (!s) return null;
    const looked = trip.clues.includes(key);
    return <button key={key} type="button" className="mys-clue" data-mystery-clue={key} data-looked={looked ? "" : undefined} data-mystery-next={nextClue === key ? "" : undefined}
      data-react={shake?.key === key ? "wobble" : undefined} aria-pressed={looked} aria-label={copy.clues[key]}
      style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w ?? 10}%`, height: `${s.h}%` }}
      onClick={() => { setShake({ key, n: (shake?.n ?? 0) + 1 }); mysteryWrite(mysteryLookIn(trip, key, variant, Date.now())); }}>
      <span className="mys-clue__mark" key={shake?.key === key ? shake.n : 0} aria-hidden="true"><Search size={18} /></span>
    </button>;
  })}</>;
}

/** The card's words for the current stage (also what Pep says). */
export function mysteryLine(trip: MysteryState, offer: MysteryOffer, lang: StudioLanguage, variant?: MysteryVariant | null): string[] {
  const copy = mysteryCopy(lang);
  const replay = mysteryReplayCopy(lang);
  switch (trip.stage) {
    case "invite": return [copy.invite];
    case "look": {
      const last = trip.clues[trip.clues.length - 1];
      if (mysteryCluesDone(trip, offer)) return variant?.landing ? [copy.clues[last], copy.cluesDone, replay.landing[variant.landing]] : [copy.clues[last], copy.cluesDone];
      if (variant?.picture && !last) return [replay.findThis];
      return last ? [copy.clues[last]] : [copy.look];
    }
    case "choose": {
      const choices = mysteryChoices(offer);
      if (trip.taken.length && choices[0] && !trip.taken.includes(choices[0])) return [replay.again];
      if (choices.length < 2) return [choices[0] === "delivery" ? replay.chooseOne : copy.chooseOne];
      if (variant?.landing && mysteryCluesDone(trip, offer)) return [replay.chooseFor[variant.landing]];
      return [choices[0] === "delivery" ? replay.chooseDeliveryFirst : copy.choose];
    }
    case "puzzle": return [copy.back.puzzle];
    case "delivery": return [copy.back.delivery];
    case "finish": return [copy.finish];
  }
}

/** A route: the trip waits on that route's stage, then the room's own door opens the EXISTING
 *  activity (the overlay's openActivity: same origin, same age gate). A move the graph refuses
 *  opens nothing. Returns whether the activity was asked for. */
export function mysteryTakeRoute(trip: MysteryState, route: MysteryRoute, offer: MysteryOffer, onActivity: (id: StudioActivityId) => void, now = Date.now()): boolean {
  const moved = mysteryGo(trip, route, offer, now);
  if (!moved || moved.stage !== route) return false;
  mysteryWrite(moved);
  onActivity(MYSTERY_ROUTE_ACTIVITY[route]);
  return true;
}

export interface MysteryTrailPanelProps extends MysteryTrailProps {
  onActivity: (id: StudioActivityId) => void;
  /** Valley Missions (missions/discover): shown under the ending's own buttons (next in the valley). */
  next?: ReactNode;
}

export function MysteryTrailPanel({ child, lang, onActivity, next: valleyNext }: MysteryTrailPanelProps) {
  const trip = useMysteryTrip(child?.id ?? "");
  const { offer, variant } = useMysteryReplay(child, lang, trip);
  // The room says its own arrival line first; the card's line follows it (one voice at a time).
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = setTimeout(() => setReady(true), 400); return () => clearTimeout(id); }, []);
  const [heard, setHeard] = useState(0);
  const lines = trip && offer ? mysteryLine(trip, offer, lang, variant) : [];
  const copy = mysteryCopy(lang);
  const signLines = trip?.stage === "finish" && heard > 0 ? [copy.signSays, copy.sign] : lines;
  useGameVoice({ childId: child?.id ?? "", lang: lang === "he" ? "he" : "en", text: signLines, cueKey: `${trip?.stage ?? ""}:${trip?.clues.length ?? 0}:${heard}`, enabled: ready && !!trip && !!offer });
  if (!offer || !child || !trip) return null;
  const titles = studioCopy(lang).activities;
  const next = mysteryNextFor(trip.stage, offer);
  const go = (to: MysteryStageId) => mysteryWrite(mysteryGo(trip, to, offer, Date.now()));
  const take = (route: MysteryRoute) => mysteryTakeRoute(trip, route, offer, onActivity);
  const routeButton = (route: MysteryRoute, primary: boolean) => <button key={route} type="button" className="mys-btn" data-primary={primary ? "" : undefined} data-mystery-route={route} onClick={() => take(route)}>
    {copy.routeLabel[route](titles[MYSTERY_ROUTE_ACTIVITY[route]]?.title ?? "")}
  </button>;
  const leave = (label: string) => <button type="button" className="mys-btn" data-quiet="" data-mystery-leave="" onClick={() => go("leave")}>{label}</button>;
  const pep = STUDIO3_CAST.pep;
  let actions: ReactNode = null;
  if (trip.stage === "invite") actions = <><button type="button" className="mys-btn" data-primary="" data-mystery-go="look" onClick={() => go("look")}>{copy.lookGo}</button>{leave(copy.notNow)}</>;
  else if (trip.stage === "look") {
    const done = mysteryCluesDone(trip, offer);
    actions = <>
      {variant?.picture && <MysteryCluePicture clue={mysteryNextClue(trip, variant)} lang={lang} />}
      <span className="mys-pips" aria-hidden="true">{(variant?.clues ?? MYSTERY_CLUES.slice(0, offer.profile.clues)).map((k) => <i key={k} data-on={trip.clues.includes(k) ? "" : undefined} />)}</span>
      <button type="button" className="mys-btn" data-primary={done ? "" : undefined} data-quiet={done ? undefined : ""} data-mystery-go="choose" onClick={() => go("choose")}>{done ? copy.next : copy.skip}</button>
    </>;
  } else if (trip.stage === "choose") actions = <>{mysteryChoices(offer).map((r, i) => routeButton(r, i === 0))}{leave(copy.notNow)}</>;
  else if (trip.stage === "puzzle" || trip.stage === "delivery") {
    const other = next.filter((s): s is MysteryRoute => s === "puzzle" || s === "delivery");
    actions = <><button type="button" className="mys-btn" data-primary="" data-mystery-go="finish" onClick={() => go("finish")}>{copy.hang}</button>{other.map((r) => routeButton(r, false))}</>;
  } else if (trip.stage === "finish") actions = <>
    <button type="button" className="mys-btn" data-mystery-go="choose" onClick={() => go("choose")}>{copy.again}</button>
    <button type="button" className="mys-btn" data-primary="" data-mystery-leave="" onClick={() => go("leave")}>{copy.done}</button>
  </>;
  return <aside className="mys-panel" dir={lang === "he" ? "rtl" : "ltr"} data-mystery-stage={trip.stage} aria-label={copy.title}>
    <div className="mys-panel__head">
      <img className="mys-panel__pep" src={pep.src360} alt="" draggable={false} decoding="async" />
      <p className="mys-panel__title">{copy.title}</p>
      <button type="button" className="mys-panel__close" data-mystery-close="" aria-label={copy.close} onClick={() => go("leave")}><X size={22} aria-hidden="true" /></button>
    </div>
    {trip.stage === "finish" && <div className="mys-sign" data-mystery-sign="">
      <span className="mys-sign__board"><small>{copy.signSays}</small><strong>{copy.sign}</strong></span>
      <span className="mys-sign__post" aria-hidden="true" />
      <button type="button" className="mys-sign__hear" data-mystery-hear="" aria-label={copy.hearSign} onClick={() => setHeard((n) => n + 1)}><Volume2 size={20} aria-hidden="true" /></button>
    </div>}
    <p className="mys-panel__line" aria-live="polite"><span className="mys-panel__speaker">{copy.speaker}: </span>{lines.join(" ")}</p>
    <div className="mys-panel__actions">{actions}</div>
    {trip.stage === "finish" && valleyNext}
  </aside>;
}
