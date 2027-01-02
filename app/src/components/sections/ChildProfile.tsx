import { GuideDoor } from "../guided/GuideDoor";
import { AreaHeading, ASPECT_ART } from "../scene/AreaHeading";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import ProfileEditDrawer from "../profile/ProfileEditDrawer";
// B-GROWTH-05 — physical measurements (spine domain 7) live here, under the child's tile.
import PhysicalGrowthCard from "./PhysicalGrowthCard";
// B-CAREPRO-06: memory text renders through the same plain-words scrub the
// Story queue uses — the parent never reads a fact in an assessment register.
import { scrubMemoryProposals, toParentWords } from "../../server/parentWordsScrub";
import { backToWeek } from "../week/weekNavigation";
import { WEEK_COPY } from "../week/weekCopy";
import { isolate } from "../../lib/bidi";
import { useHashQuery, useHashRouteKey } from "../../hooks/useHashQuery";
// v3 F-CHILD-3 — the eight areas and the ONE guided conversation.
import { ASPECT_ICONS, asAspectId, aspectOfKept, aspectOfWords, buildAspects, isTold, toldSummary, type AspectId } from "../../lib/aboutAspects";
import { keptItemsFromProfile } from "../../lib/describeChild";
import AspectCard from "../about/AspectCard";
import { PendingNote, RememberedNote, SHOWN_PENDING, StageCard, aboutAskedPendingIds, useAboutNotebook } from "../about/AboutAnswer";
import AboutChildTile from "../about/AboutChildTile";
import AboutAreaIndex from "../about/AboutAreaIndex";
import { useShellRowEnd } from "../../lib/shellSlots";
import AboutLastVisit from "../about/AboutLastVisit";
import NowWorthKnowing from "../companion/now10/NowWorthKnowing";
import { milestonesV10Copy } from "../companion/milestonesV10Copy";
import { NOW_COPY } from "../companion/nowViewCopy";
import { useNowClock } from "../companion/useNowClock";
import { ageYearsFromProfile } from "../../lib/childAge";
import { LEDGER_ID, useLedgerArrival } from "../about/useLedgerArrival";
import TellArborMore from "../describe/TellArborMore";
import KeptDescription from "../describe/KeptDescription";
import CoachDataContract from "../coach/CoachDataContract";
import { Icon } from "../ui/Icon";
import ChildStrip from "../companion/portrait/ChildStrip";
import { DsRoot } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import { aboutCopy } from "../about/aboutViewCopy";
import "../about/aboutV10.css";

/**
 * v3 F-CHILD-3 → design v10.3 (the My child frame) — My child › About
 * (#/profile): Arbor's notebook about the child, and the parent's own words.
 * The N-About boards' route:
 *  1. The notebook — one header band (kicker, the h1, one line, "Tell Arbor by
 *     voice" / "Write" — the route's ONE primary move, capture-moment, in every
 *     state — and one figure: notes waiting, with the remembered count under
 *     it), then the index: the eight areas as one row of segments, each with
 *     what was told there (a count of the parent's record, never a share) and
 *     whether something waits;
 *  2. That area — the next proposal as a card with its thread and Remember /
 *     Not this / Edit (the notebook's ONE approval home, the same write the
 *     ledger uses), the others waiting, then what the parent told Arbor about
 *     the selected area (their lines with Edit / Remove, the "Still true?"
 *     prompt, a proposal placed in the area with Confirm / No, Tell more, Open
 *     the moments). Beside it: how to read the page, what the coach sees (the
 *     weekly consent switch: a consent control never waits on a ledger read),
 *     the newest remembered fact (Edit / Forget, the day it forgets) and the
 *     last visit as one line;
 *  3. The child — Edit details, Create hero, Measurements, Moments and
 *     keepsakes, Everything Arbor remembers (the ledger, in place), How Arbor
 *     works — and the lines that name no area, with the door to tell more.
 * `?aspect=<id>` opens the conversation on that area and selects it (#/language
 * and #/strengths land here). Nothing on the page grades the child: no share,
 * no fill, no "of 8". Desktop and phone are two compositions of the same
 * objects; ONE tree renders, so each control exists once in the DOM.
 */
/** B-CAREPRO-38 — the full ledger ("Everything Arbor remembers"), loaded when
 *  the parent opens it (or arrives on a retired #/memory link). */
const ChildMemoryLedger = React.lazy(() => import("./ChildMemory"));

/** The route's ONE primary move (B-SHELL-26): capture-moment, on "Tell Arbor
 *  by voice" — telling Arbor one thing, rendered once in every state. */
const CAPTURE_MOVE = { "data-primary-move": "capture-moment" } as const;

/** Stop 1, "Answer Arbor": the route's first module (desktop: the stage and the rail; phone: the scene and the tell box). */
type SheetMode = "write" | "voice";
type SheetOpen = { aspect: AspectId | null; mode: SheetMode };

export default function ChildProfile() {
  const { childProfile, approvedMemoryItems, pendingMemoryItems, activeTab, memoryReviewError, retryMemoryReview, setActiveTab } = useArbor();
  const { t, uiLang } = useLanguage();
  const copy = aboutCopy(uiLang);
  const now = useNowClock();
  // V77 (N-About-D): the pill row ends "Monday 16 November · nothing is remembered without your approval".
  useShellRowEnd({ suffix: copy.rowEndSuffix });
  const composition = useComposition();
  const desk = composition === "desk";
  const first = childProfile.name.split(" ")[0] || childProfile.name;
  const [editingProfile, setEditingProfile] = useState(false);
  const [keepsakesOpen, setKeepsakesOpen] = useState(false);
  const [picked, setPicked] = useState<AspectId | null>(null);

  // The query wins: `?aspect=lang` opens the conversation on that area. A tap
  // (or closing) is remembered against the query it was made under, so a new
  // `?aspect=` reopens and the same one does not reopen after Close.
  const hashQuery = useHashQuery();
  const queryAspect = asAspectId(hashQuery.get("aspect"));
  const reviewPending = hashQuery.get("section") === "pending";
  const notesHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (reviewPending) notesHeading.current?.focus();
  }, [reviewPending, childProfile.id]);
  // B-CAREPRO-38: #/memory and #/child-memory retired into this page (one home
  // for approve, correct and forget). Arriving on one — a typed or shared link,
  // or an in-app door that still names "memory" — opens the ledger in place.
  const routeKey = useHashRouteKey();
  const ledgerAsked = activeTab === "memory" || routeKey === "memory" || routeKey === "child-memory";
  // Once per arrival (the query VALUE, never the per-render URLSearchParams); then the toggle owns it.
  // A fact link (`?fact=`) is its own arrival so Correct / Forget can open on that row.
  const factId = hashQuery.get("fact");
  const ledgerSection = hashQuery.get("section") ?? (factId ? `fact:${factId}` : null);
  const [ledgerOpen, toggleLedger] = useLedgerArrival(ledgerAsked, ledgerSection);
  const [tap, setTap] = useState<{ from: AspectId | null; open: SheetOpen | null } | null>(null);
  const sheet: SheetOpen | null = tap && tap.from === queryAspect
    ? tap.open
    : queryAspect ? { aspect: queryAspect, mode: "write" } : null;
  const openSheet = (aspect: AspectId | null, mode: SheetMode) => setTap({ from: queryAspect, open: { aspect, mode } });
  const closeSheet = () => setTap({ from: queryAspect, open: null });

  // B-CAREPRO-06: the areas read the scrubbed lists; a fact the scrub drops
  // is not shown here and stays in the ledger.
  const aspects = useMemo(() => buildAspects({
    profile: childProfile,
    approved: scrubMemoryProposals(approvedMemoryItems),
    pending: scrubMemoryProposals(pendingMemoryItems),
    words: toParentWords,
  }), [childProfile, approvedMemoryItems, pendingMemoryItems]);
  const { told, dated } = toldSummary(aspects);
  // B-CAREPRO-38: the proposals this page already asks about (areas + the cards) — the ledger leaves them out.
  const askedHere = useMemo(() => aboutAskedPendingIds(pendingMemoryItems, aspects), [pendingMemoryItems, aspects]);
  const toldLine = told === 0
    ? t("companion.about.toldNone")
    : told === 1
    ? t(dated ? "companion.about.toldOne" : "companion.about.toldOneUndated")
    : t(dated ? "companion.about.toldMany" : "companion.about.toldManyUndated", { n: told });

  // v10.3: the index picks ONE area for the panel — the tapped one, else the
  // area of `?aspect=`, else the first with a proposal waiting, else the first told.
  const waitingAreas = new Set(aspects.filter((a) => a.pending).map((a) => a.id));
  const selectedId: AspectId = picked ?? queryAspect ?? aspects.find((a) => a.pending)?.id ?? aspects.find(isTold)?.id ?? aspects[0].id;
  const selected = aspects.find((a) => a.id === selectedId) ?? aspects[0];
  // Each of the parent's kept lines has one place: its area's panel, or (no area) the tile in stop 3.
  const keptAll = keptItemsFromProfile(childProfile);
  const keptHere = new Set(keptAll.filter((item) => aspectOfKept(item) === selectedId).map((item) => item.words.trim().toLowerCase()));
  const anyUnplaced = keptAll.some((item) => aspectOfKept(item) === null);

  const nb = useAboutNotebook(aspects);
  const stage = nb.waiting[0] ?? null;
  const alsoWaiting = nb.waiting.slice(1, SHOWN_PENDING);
  const newest = nb.remembered[0] ?? null;
  const openKeepsakes = () => {
    setKeepsakesOpen(true);
    if (!ledgerOpen) toggleLedger();
    setTimeout(() => document.getElementById("memory-keepsakes")?.scrollIntoView({ block: "start" }), 300);
  };

  /* ── the page's first lines, what waits, and the areas ─────────────────────────────── */

  const tellButtons = (
    <div className="line about-tell-btns" data-testid="profile-hub-hero" role="group" aria-label={t("companion.about.title", { name: first })}>
      <button type="button" className={`about-btn main touch-target`} data-testid="about-voice" {...CAPTURE_MOVE} onClick={() => openSheet(null, "voice")}>
        <Icon name="graphic_eq" size={18} />{t("companion.about.voice")}
      </button>
      <button type="button" className={`about-btn touch-target`} data-testid="about-write" onClick={() => openSheet(null, "write")}>
        <Icon name="edit" size={18} />{t("companion.about.write")}
      </button>
    </div>
  );
  // A count of notes in the notebook, with its unit in words; no figure for zero.
  // V77: one remembered fact names the real area it is kept under.
  const rememberedArea = nb.approved.length === 1 ? (aspects.find((a) => a.known?.memoryId === nb.approved[0].memoryId)?.id ?? aspectOfWords(nb.approved[0].fact)) : null;
  const rememberedSub = nb.approved.length === 0 ? undefined
    : rememberedArea ? copy.figRememberedUnder(nb.approved.length, t(`companion.about.aspect.${rememberedArea}`)) : copy.figRemembered(nb.approved.length);
  const count = nb.pending.length > 0
    ? <><b>{nb.pending.length}</b><span> {copy.figWaiting}{rememberedSub && <> · {rememberedSub}</>}</span></>
    : nb.approved.length > 0 ? copy.figRemembered(nb.approved.length) : null;

  const band = (
    <section className="about-stack" id="areas" data-module="about-aspects" aria-labelledby="about-title">
      <div className="about-lede">
        <p>{t("companion.about.memory.sub")}</p>
        {tellButtons}
        <p className="about-count">
          {count && <span data-testid="about-notes-count">{count}</span>}
          <span data-testid="about-told-line">{toldLine}</span>
        </p>
      </div>
      {memoryReviewError ? (
        <p className="about-card about-note" role="status" data-testid="about-memory-error">
          {t("companion.about.memory.loadFailed")}{" "}
          <button type="button" className="ds-link touch-target" onClick={retryMemoryReview}>{t("err.retry")}</button>
        </p>
      ) : stage && (
        <div className="about-card about-wait">
          <h2 className="about-h">{copy.waitingForYou}</h2>
          <StageCard m={stage} stored={nb.storedOf(stage)} index={0} queueLength={nb.waiting.length} compact={!desk} onEdited={retryMemoryReview} />
          {alsoWaiting.length > 0 && <h3 className="lab about-also">{copy.alsoWaiting}</h3>}
          {alsoWaiting.map((m) => <PendingNote key={m.memoryId} m={m} />)}
        </div>
      )}
      <AboutAreaIndex aspects={aspects} selected={selectedId} waiting={waitingAreas} onSelect={setPicked} phone={!desk} />
    </section>
  );
  /* ── stop 2: the selected area, what you told ─────────────── */

  const note = !memoryReviewError && !stage && (
    nb.pending.length > 0
      ? <p className="about-note" data-testid="about-memory-in-areas">{t("companion.about.memory.inAreas")}</p>
      : <p className="about-note" data-testid="about-memory-empty">{nb.approved.length > 0 ? t("companion.about.memory.allChecked") : t("companion.about.memory.empty")}</p>
  );

  const panel = (
    <div className="about-card about-panel">
      <h2 className="about-h" id="about-area-title"><AreaHeading art={ASPECT_ART[selectedId]}>{t(`companion.about.aspect.${selectedId}`)}</AreaHeading></h2>
      <GuideDoor domain={({temper:"identity",lang:"area-talking",social:"area-playing",routine:"daily",sleep:"area-body",senses:"state",school:"area-thinking",strengths:"identity"})[selectedId]} />
      <AspectCard
        key={selectedId}
        state={selected}
        name={first}
        onTell={(id) => openSheet(id, "write")}
        onEditDetails={() => setEditingProfile(true)}
        keptWords={keptHere}
        kept={<KeptDescription bare testId={`about-kept-${selectedId}`} filter={(item) => aspectOfKept(item) === selectedId} />}
      />
      {note}
    </div>
  );

  const rememberedNote = newest && !memoryReviewError
    ? <RememberedNote m={newest} stored={nb.storedOf(newest)} onEdited={retryMemoryReview} />
    : null;
  // V77 (N-About-D): "Worth knowing at three" closes the desk rail — the shared
  // card bound to today's reviewed Learn pick (My child's same card and kicker
  // rule); no new developmental sentence. The phone board does not draw it.
  const msCopy = milestonesV10Copy(uiLang);
  const years = Math.floor(ageYearsFromProfile(childProfile) ?? 0);
  const worthKicker = years >= 1 && years < msCopy.ageWords.length ? msCopy.worthKnowingAt.replace("{age}", msCopy.ageWords[years]) : msCopy.worthKnowing;
  const rail = (
    <>
      <CoachDataContract ledgerUnreadable={memoryReviewError} />
      {rememberedNote}
      {desk && <AboutLastVisit className="about-card about-visit-link" />}
      {desk && (
        <div className="about-know" data-testid="about-worth-knowing">
          <NowWorthKnowing lang={uiLang === "he" ? "he" : "en"} kicker={worthKicker} readMinutes={NOW_COPY[uiLang === "he" ? "he" : "en"].readMinutes}
            composition="phone" now={now} source="about-worth-knowing" />
        </div>
      )}
    </>
  );

  /* ── stop 3: the child, and the lines that name no area ─────────────────── */

  // B-GROWTH-05 — Measurements: the parent-logged growthEntries log, the
  // UNCHANGED card, closed by default; the pediatrician packet still reads the
  // same collection. The route's ONE disclosure; the log is the demoted module (R25).
  const measurements = (
    <details data-testid="profile-measurements" data-module-disclosure="about-details" className="about-measurements">
      <summary className="about-go">{t("elev.growthTruth.profile.measurements.title")}<Icon name="expand_more" size={20} className="about-more" /></summary>
      <div data-module="about-measurements" data-module-demoted className="about-measurements-body">
        <PhysicalGrowthCard embedded />
      </div>
    </details>
  );

  const ledger = ledgerOpen && (
    <div id={LEDGER_ID} data-testid="about-memory-ledger" className="about-memory-ledger" style={{ scrollMarginBlockStart: "calc(var(--sticky-offset, 0px) + 12px)" }}>
      <React.Suspense fallback={<p role="status" className="small">{t("aria.loading")}</p>}>
        <ChildMemoryLedger hidePendingIds={askedHere} focusFactId={factId} keepsakesOpen={keepsakesOpen} />
      </React.Suspense>
    </div>
  );

  const childRow = (
    <div className="about-stack" data-module="about-told">
      <AboutChildTile compact={!desk} onEditDetails={() => setEditingProfile(true)} measurements={measurements} onKeepsakes={openKeepsakes}
        onLedger={toggleLedger} ledgerOpen={ledgerOpen} onHowItWorks={() => setActiveTab("science")} />
      {/* The door to the ONE guided conversation, and the lines that name no area. */}
      <KeptDescription testId="memory-describe" filter={(item) => aspectOfKept(item) === null} title={anyUnplaced ? copy.otherTold : undefined} placedNote={copy.keptInAreas} />
    </div>
  );

  const sheets = (
    <>
      {sheet && <TellArborMore key={`${sheet.aspect ?? "all"}-${sheet.mode}`} aspect={sheet.aspect} mode={sheet.mode} onClose={closeSheet} />}
      <ProfileEditDrawer open={editingProfile} onClose={() => setEditingProfile(false)} />
    </>
  );

  // Week opens the existing About ledger with its complete, scrubbed queue.
  // Don't mount the area cards too, or one proposal would have two controls.
  if (reviewPending) {
    const lang = uiLang === "he" ? "he" : "en";
    const copy = WEEK_COPY[lang];
    const left = nb.pending.filter(m => m.childId === childProfile.id && m.status === "pending").length;
    return (
      <DsRoot composition={composition} className="ds-about" data-testid="profile-about" aria-labelledby="about-title">
        <section className="about-week-notes" data-testid="week-notes">
          <button type="button" className="ds-link touch-target" onClick={backToWeek} data-testid="week-notes-back">
            <Icon name="arrow_back" size={18} className="rtl:-scale-x-100" />{copy.back}
          </button>
          <h1 className="hero" id="about-title" tabIndex={-1} ref={notesHeading}>{copy.notesFor(isolate(first, lang))}</h1>
          {!memoryReviewError && !left && <p role="status">{copy.clearNotes}</p>}
          <React.Suspense fallback={<p role="status" className="small">{t("aria.loading")}</p>}>
            <ChildMemoryLedger key={childProfile.id} pendingOnly />
          </React.Suspense>
        </section>
      </DsRoot>
    );
  }

  return (
    <DsRoot composition={composition} className="ds-about" data-testid="profile-about" aria-labelledby="about-title">
      <ChildStrip title={t("companion.about.memory.title", { name: first })} titleId="about-title" className="about-scene long" />
      <div className="about-page">
        <div className="about-main">
          {band}
          <section id="area" data-module="about-answer" aria-labelledby="about-area-title">{panel}</section>
          <section className="about-stack" id="child" aria-labelledby="about-child-title">
            {childRow}
            {ledger}
          </section>
        </div>
        <aside className="about-side">{rail}</aside>
      </div>
      {sheets}
    </DsRoot>
  );
}
