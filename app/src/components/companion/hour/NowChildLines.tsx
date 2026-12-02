import React, { useMemo } from "react";
import { useArbor } from "../../../context/ArborContext";
import { useProfileOptional } from "../../../context/ProfileContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useChildCollection } from "../../../hooks/useChildCollection";
import { goToRoute } from "../../../hooks/useHashQuery";
import { initialMilestones } from "../../../initialData";
import { hydrateMilestones } from "../../../context/milestoneHydration";
import { ageMonthsFromProfile } from "../../../lib/childAge";
import { formatChildAge } from "../../../lib/age/format";
import { comparisonAgeMonths, milestoneText } from "../../../lib/milestoneData";
import { nextNoticeIds } from "../../../lib/milestones/selectByShelf";
import { isolate } from "../../../lib/bidi";
import { fmtDay } from "../../../lib/formatDate";
import { todayActionId, type ActionLoopEntry } from "../../../actionLoop/model";
import { readSkippedCarryOvers, selectCarryOverAction } from "../../overview/carryOverAction";
import { reasonForThisOpen } from "../../../lib/tomorrowReason";
import { familyOfferLines, pendingActionFollowUp, readOfferLedger, type OfferState } from "../../../lib/companionOffer";
import { loadPrefs, shownNudgesToday } from "../../../growth/jitaiPrefs";
import { isContinuationKind } from "../../overview/continuation";
import Icon from "../../ui/Icon";
import type { BehaviorLog, ChildProfile, Milestone } from "../../../types";
import { parentWords } from "../../../lib/recordCounts";
import { isPhotoOnlyMoment } from "../../../lib/kept/photoOnly";
import { NOW_HOUR_COPY } from "./nowHourCopy";

/**
 * H04 (DS-Objects: "each child’s line, newest and next"): one summary line
 * per child under the hour list — the active child first, a single child
 * included. Newest is the parent's OWN words of the newest moment the parent
 * wrote (lib/recordCounts parentWords: fail closed on any other provenance —
 * an AI draft, an unverified or co-parent row, a conversation proposal — and
 * never a generated response; a photo-only moment's caption is Arbor's, not
 * the parent's), quoted in the locale's quotes, with its day. Next is the next thing to notice from the catalogue (never "should",
 * never an age norm; labelled "Next to notice", never a target, G-CLIN). A sibling's continuation (carry-over, tomorrow's reason;
 * B-TODAY-18 FamilyOfferLines) takes Next's place for that sibling. Counts
 * only, never a ratio. The line is a glance: it opens the child's portrait.
 */

/** The newest moments read per child to find the parent's own words (a photo-only or structured moment has none). */
export const NEWEST_LOOKBACK = 5;

/** At most this many children get a line (two listeners each). */
export const MAX_CHILD_LINES = 6;

/**
 * The parent's own words of a moment, or "" — never the generated response, never
 * text of another provenance (parentWords fails closed), never Arbor's own photo caption.
 */
export function ownWords(log: Partial<Pick<BehaviorLog, "behaviorType" | "trigger" | "notes" | "contentSource" | "photoAttachment">>): string {
  return isPhotoOnlyMoment(log) ? "" : parentWords(log);
}

export default function NowChildLines({ now }: { now: Date }) {
  const { childProfile } = useArbor();
  const profileCtx = useProfileOptional();
  const { uiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = NOW_HOUR_COPY[lang];
  const all = profileCtx?.profiles?.length ? profileCtx.profiles : [childProfile as ChildProfile];
  // The active child first; the rest keep the family's order.
  const ordered = [...all.filter((p) => p.id === childProfile.id), ...all.filter((p) => p.id !== childProfile.id)].slice(0, MAX_CHILD_LINES);
  if (ordered.length === 0) return null;
  const open = (id: string) => {
    if (id !== childProfile.id) profileCtx?.setActiveChild(id);
    goToRoute("timeline");
  };
  return <section className="nh-children" aria-labelledby="now-hour-children" data-testid="now-child-lines">
    <h2 className="nh-children-title" id="now-hour-children">{copy.children}</h2>
    <ul className="nh-children-list">
      {ordered.map((p) => <ChildLine key={p.id} profile={p} active={p.id === childProfile.id} now={now} onOpen={() => open(p.id)} />)}
    </ul>
  </section>;
}

function useSiblingReason(childId: string, skip: boolean, now: Date): string | null {
  const { t } = useLanguage();
  const loops = useChildCollection<ActionLoopEntry>(skip ? "" : childId, "actionLoops");
  // Now re-renders on every clock tick: the offer state (localStorage reads) is rebuilt once a minute, or when the loops change.
  const minute = Math.floor(now.getTime() / 60_000);
  return useMemo(() => {
    if (skip) return null;
    const nowMs = minute * 60_000;
    const pending = selectCarryOverAction(loops.items, todayActionId(childId), nowMs, readSkippedCarryOvers());
    const reason = reasonForThisOpen(childId, nowMs);
    const state: OfferState = {
      nowMs, surface: "today", pendingFollowUp: pendingActionFollowUp(pending),
      tomorrowReason: reason ? { kind: reason.kind } : null, whatChanged: null, appointment: null,
      screeningRecheckDue: false, nudge: null, groundedStep: null,
      prefs: loadPrefs(), shownToday: shownNudgesToday(nowMs), ledger: readOfferLedger(childId),
    };
    const offer = familyOfferLines([{ childId, state }])[0]?.offer ?? null;
    return offer && isContinuationKind(offer.kind) ? t(offer.reasonKey, offer.reasonVars) : null;
  }, [childId, skip, loops.items, minute, t]);
}

function ChildLine({ profile, active, now, onOpen }: { profile: ChildProfile; active: boolean; now: Date; onOpen: () => void }) {
  const { milestones: activeMilestones } = useArbor();
  const { uiLang, t } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const copy = NOW_HOUR_COPY[lang];
  const name = (profile.name || "").split(" ")[0];
  const logs = useChildCollection<BehaviorLog>(profile.id, "behaviorLogs", { orderByField: "timestamp", orderDir: "desc", max: NEWEST_LOOKBACK });
  // The active child's milestones are already held by the app; a sibling's are read here.
  // Read only: no seed is passed, so nothing is written to a sibling's collection (an empty one reads as the catalogue).
  const stored = useChildCollection<Milestone>(active ? "" : profile.id, "milestones");
  const milestones = useMemo(() => (active ? activeMilestones ?? [] : hydrateMilestones(stored.items, initialMilestones)), [active, activeMilestones, stored.items]);
  const months = ageMonthsFromProfile(profile, now);
  const nextId = useMemo(() => (months === null ? null : nextNoticeIds(milestones, comparisonAgeMonths(months, profile.preterm?.gestationalWeeks), 1)[0] ?? null), [milestones, months, profile.preterm?.gestationalWeeks]);
  const next = nextId ? milestones.find((m) => m.id === nextId) ?? null : null;
  const sibling = useSiblingReason(profile.id, active, now);
  const newest = logs.items.find((log) => ownWords(log));
  const words = newest ? ownWords(newest) : "";
  const age = formatChildAge(profile, t, now);
  const nextText = sibling ?? (next ? milestoneText(next, "title", t, { gender: profile.gender ?? null }) : "");
  return <li className="nh-child" data-testid="now-child-line" data-child-id={profile.id} data-active={active ? "true" : undefined}>
    <div className="nh-child-head">
      <b className="nh-child-name" dir="auto">{isolate(name, lang)}</b>
      {age && <span className="nh-child-age">{age}</span>}
      <button type="button" className="nh-child-open" data-testid="now-child-open" onClick={onOpen}>
        {copy.openPortrait(isolate(name, lang))}<Icon name="chevron_right" size={18} className="rtl:-scale-x-100" />
      </button>
    </div>
    {/* Moments kept without words (a photo, a structured answer) omit the row; "nothing kept" is said only when nothing is. */}
    {(words || (logs.loaded && logs.items.length === 0)) && <p className="nh-child-row" data-testid="now-child-newest">
      <span className="nh-child-label">{copy.newest}</span>{" "}
      {words ? <><bdi dir="auto" className="nh-child-quote">{t("elev.loop.ms.quoted", { text: words })}</bdi>{newest?.timestamp && <span className="nh-child-day"> · {fmtDay(newest.timestamp, lang)}</span>}</>
        : <span>{copy.nothingKept}</span>}
    </p>}
    {nextText && <p className="nh-child-row" data-testid="now-child-next" data-next={sibling ? "continuation" : "notice"}>
      <span className="nh-child-label">{sibling ? copy.nextUp : copy.next}</span>{" "}<bdi dir="auto">{nextText}</bdi>
    </p>}
  </li>;
}
