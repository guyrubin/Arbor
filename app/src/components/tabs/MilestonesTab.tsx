import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { celebrate as fireCelebration } from "../../lib/celebrate";
import { Icon } from "../ui/Icon";
// W5 celebration chain — the shared E7 celebration grammar layered on a fresh
// milestone "yes" (once per milestone id, ≤1/session), plus the threshold-
// crossing pride card (Rule A bars it from Today; the Map is its home).
import { hasCelebrated, markCelebrated } from "../ui/CelebrationMoment";
import PrideMomentCard from "../overview/PrideMomentCard";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
// AI-17 — the explain route's two structured fields are rendered as fields
// (prose, then one framed step), not glued into markdown and re-parsed.
import { ExplainAnswerBlock } from "../ui/ExplainAnswer";
import { explainAnswerText, isEmptyExplainAnswer, type ExplainAnswer } from "../../lib/explainAnswer";
// GP-23 — the two AI answers a parent reads WHILE marking milestones were the
// least structured AI in the app: raw markdown, an English-only failure
// string, no why-line, no provenance, nothing to keep. They now ride the same
// shared action cluster every other content object uses.
import { ContentActionBar } from "../ui/ContentActionBar";
import { UrgentSupport } from "../safety/UrgentSupport";
import { cardCls } from "../ui/kit";
import { authHeaders, getAiLanguage } from "../../lib/api";
import { DOMAIN_REFERENCES, DOMAIN_REFERENCE_LABEL_KEY } from "../../lib/milestoneReferences";
import { noticedMilestoneCounts } from "../../lib/record/counts";
import { MILESTONE_AGE_BANDS, ageWindowMilestones, bandForAgeMonths, comparisonAgeMonths, correctedAge, explainMilestonePrompt, milestoneAgeGroupText, milestoneAgeWindow, milestoneBandLabel, milestoneText, selectNextMilestones } from "../../lib/milestoneData";
import { useObservations } from "../../hooks/useObservations";
import { ownWordsByShelf, shelfDayLabel, tileWordsExcept, type ShelfEntryWords } from "../../lib/journal/shelfView";
import { keptDay, keptThings } from "../../lib/kept/keptThings";
// UND-7 — fail-closed gate for the governed milestone example-media slot
// (missing reviewer/rightsRef → never renders; ships with zero media entries).
import { isRenderableMilestoneMedia } from "../../content/governance";
// B0 — months-precise age spine
import { ageLabelForMonths, ageYearsFromProfile } from "../../lib/childAge";
// GP-10 — the record keeps DATES and "first time" language; Wave G strings.
import { tGCare } from "../../lib/growthCareText";
import { fmtDay, fmtDayV10 } from "../../lib/formatDate";
// LL-A3 — milestone → Learn Library "why this matters" door
import { bestCardForDomain } from "../../learn/learnLibrary";
import { LEARN_CARDS } from "../../learn/learnCards";
// UND-3 — the ONE canonical watch derivation feeds the "Gentle watch points" card.
import { HeroAvatar } from "../ui/HeroAvatar";
// GP-31 — a first is a note and a date, not a boolean. The editor lives in
// components/milestones; the record's pure helpers live in lib/firstsKeepsake
// (beside lib/firsts, which owns the CELEBRATION of a first).
// B-GROWTH-10 — persistence is the registered `keepsakes` subcollection.
import FirstKeepsakeSheet from "../milestones/FirstKeepsakeSheet";
import { ReceiptNoteLine, undoThen, useReceiptNote } from "../ui/Receipt";
import MilestoneKeptNote, { MilestoneKeptStatus } from "../milestones/MilestoneKeptNote";
import { useMilestoneKeptNotes } from "../../hooks/useMilestoneKeptNotes";
import {
  keepsakeDoc, keepsakeMapFromDocs, migrateLocalKeepsakes, upsertKeepsake,
  type FirstKeepsake, type KeepsakeDoc, type KeepsakeDraft,
} from "../../lib/firstsKeepsake";
import { useChildCollection } from "../../hooks/useChildCollection";
import { DEVELOPMENTAL_DOMAIN_IDS, DOMAIN_IDS, domainName, primaryDomainLabel, type DomainId } from "../../lib/domains/registry";
import { DevelopmentalDomainId, Milestone } from "../../types";
import { ageMonthsOf } from "../../lib/age/forChild";
import { localDay, type ObserveStatus } from "../../lib/milestones/observe";
import { milestoneAgeLine } from "../../lib/milestoneAgeLine";
import { selectNextMilestonesByShelf, shelfOfMilestone } from "../../lib/milestones/selectByShelf";
import { groupMilestonesByShelf, matchesMilestoneQuery, noticedByShelf, shelfBands } from "../../lib/milestones/shelfMap";
import { SHELF_IDS, shelfDef, shelfLabel, type ShelfId } from "../../lib/shelves/registry";
import NoticeCard from "../loop/NoticeCard";
// B-DESIGN-03 (P7-DESIGN blend frame): the route's answers are the ONE segmented
// control; each shelf row group leads with its duotone glyph and a section head.
import { SegmentedAnswers } from "../ui/SegmentedAnswers";
import { SectionHead } from "../ui/SectionHead";
import { practiceText } from "../loop/PracticeCard";
import { renderablePractices } from "../../content/pilotRenderable";
// B-DESIGN-03: the 44 px duotone glyph (components/ui). Today / Journal keep the
// shipped flat chip (components/loop/ShelfGlyph) until B-DESIGN-04 moves them.
import { ShelfGlyph } from "../ui/ShelfGlyph";
// v10.1: the list view of My child › Milestones, in the design system's frame.
import { DsRoot, Guide, Route, RouteHead, RouteSection, Token } from "../../design/primitives";
import { useComposition } from "../../design/useComposition";
import MilestonesBand from "../companion/MilestonesBand";
import DevelopmentMap from "../companion/DevelopmentMap";
import { EarlierLater } from "../companion/AreaRowDetail";
import { firstMilestoneRecord } from "../companion/milestonesModel";
import { useMilestonesRowEnd } from "../companion/useMilestonesRowEnd";
import { NOTICE_ANSWER_KEYS } from "../loop/NoticeCard";
import { DOMAIN_ICONS } from "../../lib/domains/icons";
import { bandForAgeMonths as screeningBand } from "../../lib/screening";
import MilestonesReadGuide from "../companion/MilestonesReadGuide";
import { seenTotals } from "../companion/milestonesModel";
import { milestonesV10Copy } from "../companion/milestonesV10Copy";
import "../companion/milestonesV10.css";

/** NEXTLEVEL critic r1: "Born early?" leads the rail only while correction
 *  applies (under ~24 months, or a gestation is set); otherwise the same
 *  control waits in a quiet disclosure — reachable, never the fold's action. */
function BornEarlyFrame({ inline, summary, children }: { inline: boolean; summary: string; children: React.ReactNode }) {
  return inline ? (
    <div className={`${cardCls} min-w-0 p-4`}>{children}</div>
  ) : (
    <details data-testid="ms-born-early-disclosure" className={`${cardCls} min-w-0 px-4 py-1`}>
      <summary className="flex min-h-11 cursor-pointer items-center t-sm font-bold" style={{ color: "var(--arbor-muted)" }}>{summary}</summary>
      <div className="pb-3 pt-1">{children}</div>
    </details>
  );
}

/** NEXTLEVEL critic r1 (B-NEXTLEVEL-NEW-1i/1j) — pure: the newest milestone
 *  the parent marked "yes" that carries its own date (observationUpdatedAt).
 *  An undated tick never leads — the sentence quotes a date, so it needs one. */
export function latestNoticedMilestone<M extends { checked: boolean; observationUpdatedAt?: string }>(
  milestones: readonly M[],
): { milestone: M; at: string } | null {
  let best: { milestone: M; at: string; t: number } | null = null;
  for (const m of milestones) {
    if (!m.checked || !m.observationUpdatedAt) continue;
    const t = Date.parse(m.observationUpdatedAt);
    if (!Number.isFinite(t)) continue;
    if (!best || t > best.t) best = { milestone: m, at: m.observationUpdatedAt, t };
  }
  return best ? { milestone: best.milestone, at: best.at } : null;
}

function celebrate() {
  // ONE capped, brand-coloured, reduced-motion-safe burst — the Law 7 caps
  // (≤12 particles / ≤800 ms) and the reduced-motion gate live in lib/celebrate.
  fireCelebration({ kind: "milestone" });
}

export default function MilestonesTab() {
  const {
    milestones,
    setMilestoneObservation,
    restoreMilestone,
    addCustomMilestone,
    setActiveTab,
    seedCoach,
    childProfile,
    updateChild,
    deleteMilestone,
    updateMilestoneTitle,
    requestLearnRead,
    // GP-23 "Keep this": the canonical save verb writes the answer into the
    // child's `insights` record (the TJB-04 seam) — one tap, no new sink.
    keepBehaviorInsight,
    unkeepBehaviorInsight,
    behaviorLogs,
  } = useArbor();

  const { t, uiLang, aiLang } = useLanguage();
  const composition = useComposition();
  const desk = composition === "desk";
  useMilestonesRowEnd(milestones, uiLang);
  const v10 = milestonesV10Copy(uiLang);
  /* B-GROWTH-26 — the catalogue's domain list and every domain NAME come from
     the one domain registry (lib/domains/registry.ts, EN + HE in
     lib/i18nElevation/domains.ts): the same names Growth and Science print.
     No framework.json label, no screen.domain.* private dictionary. */
  const domainOptions = useMemo(() => DEVELOPMENTAL_DOMAIN_IDS.map((id) => ({ id })), []);
  // B-SHELL-28: one label per map row — the primary domain, never the cross-tag.
  const domainLabel = (id: string) => primaryDomainLabel("developmental", id, t);
  // AI-17: the explain route's TWO structured fields are held as they arrive.
  // They used to be glued into a markdown string here and re-parsed by a
  // markdown renderer downstream, which threw the structure away.
  const [explanations, setExplanations] = useState<Record<string, ExplainAnswer>>({});
  const [explaining, setExplaining] = useState<Record<string, boolean>>({});
  // GP-23: a failed explain is a STATE, not a fake answer. It used to be a
  // hard-coded English markdown heading rendered through
  // MarkdownBlock — untranslated, unstyled, and indistinguishable from real
  // guidance to anything downstream.
  const [explainFailed, setExplainFailed] = useState<Record<string, boolean>>({});
  // UND-8 — inline rename/delete for custom milestones (replaces the native
  // window.prompt/window.confirm dialogs — jarring, untranslated, un-themeable).
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // GP-31 / B-GROWTH-10 — the keepsakes this child's parent has written, in
  // the registered `keepsakes` subcollection (doc id = milestone id): synced
  // across devices, in the GDPR export, erased with the child. The
  // collection is per child, so one child's notes never appear under a
  // sibling's milestones.
  const keepsakeCol = useChildCollection<KeepsakeDoc>(childProfile.id, "keepsakes");
  const keepsakes = useMemo(() => keepsakeMapFromDocs(keepsakeCol.items), [keepsakeCol.items]);
  const keptNotes = useMilestoneKeptNotes(childProfile.id, milestones, keepsakeCol);
  const [keepsakeSelection, setKeepsakeSelection] = useState<{ scope: string; id: string | null }>({ scope: keptNotes.scope, id: null });
  if (keepsakeSelection.scope !== keptNotes.scope) {
    // Retire the selection during render, including A → B → A before effects.
    setKeepsakeSelection({ scope: keptNotes.scope, id: null });
  }
  const keepsakeFor = keepsakeSelection.scope === keptNotes.scope ? keepsakeSelection.id : null;
  const setKeepsakeFor = (id: string | null) => setKeepsakeSelection({ scope: keptNotes.scope, id });
  // One-time migration of the legacy device-local map
  // (`arbor.firstsKeepsakes.<childId>`): once per child per mount, and never
  // in the first commit after a child switch, when the collection still
  // holds the PREVIOUS child's documents.
  const keepsakeChildSeen = useRef(childProfile.id);
  const keepsakeMigratedFor = useRef<string | null>(null);
  useEffect(() => {
    const switched = keepsakeChildSeen.current !== childProfile.id;
    keepsakeChildSeen.current = childProfile.id;
    if (switched || !keepsakeCol.loaded || keepsakeMigratedFor.current === childProfile.id) return;
    keepsakeMigratedFor.current = childProfile.id;
    migrateLocalKeepsakes(childProfile.id, keepsakes, keepsakeCol.upsert).catch(() => {
      keepsakeMigratedFor.current = null; // the local key stays; the next load retries
    });
  }, [childProfile.id, keepsakeCol.loaded, keepsakeCol.items, keepsakeCol.upsert, keepsakes]);
  // v3 F-CHILD-1: both return the write, so the sheet's receipt waits for it.
  const saveKeepsake = (draft: KeepsakeDraft) => {
    const next = upsertKeepsake(keepsakes, draft, new Date().toISOString());
    return keepsakeCol.upsert(keepsakeDoc(next[draft.milestoneId]));
  };
  // B-STATUS-01: a saved keepsake and a kept explanation answer under the
  // milestone they belong to — ONE receipt line, Undo back to what was there.
  const msReceipt = useReceiptNote();
  const [msReceiptFor, setMsReceiptFor] = useState<{ kind: "keepsake" | "explain"; id: string } | null>(null);
  const answerUnder = (kind: "keepsake" | "explain", id: string, text: string, onUndo: () => unknown) => {
    setMsReceiptFor({ kind, id });
    msReceipt.show({ text, undo: { label: t("elev.keep.undo"), testId: `ms-${kind}-undo`, onUndo: undoThen(onUndo, msReceipt.clear) } });
  };
  const receiptUnder = (kind: "keepsake" | "explain", id: string) =>
    msReceiptFor?.kind === kind && msReceiptFor.id === id
      ? <ReceiptNoteLine note={msReceipt.note} testId={`ms-${kind}-receipt`} size="sm" className="mt-2" />
      : null;
  const explainKept = (milestoneId: string, kept: string | null) => {
    if (kept) answerUnder("explain", milestoneId, t("beh.analysis.kept", { name: (childProfile.name || "").split(" ")[0] }), () => unkeepBehaviorInsight(kept));
  };
  const keepsakeSaved = (saved: KeepsakeDraft, before: FirstKeepsake | null) => {
    const item = milestones.find((m) => m.id === saved.milestoneId);
    const title = item ? milestoneText(item, "title", t, { gender: childProfile.gender }) : "";
    answerUnder("keepsake", saved.milestoneId, t("elev.loop.receipt.keepsakeKept", { title }),
      () => (before ? keepsakeCol.upsert(keepsakeDoc(before)) : keepsakeCol.remove(saved.milestoneId)));
  };
  const dropKeepsake = (milestoneId: string) => {
    return keepsakeCol.remove(milestoneId);
  };
  const openKeepsake = keepsakeFor ? milestones.find((m) => m.id === keepsakeFor) ?? null : null;

  /** One place decides what a mark does. Celebration fires ONLY on a fresh
   *  "yes" (never on uncheck / not_yet / not_sure): confetti stays the light
   *  layer, and the FULL CelebrationMoment (parent-mediated share included)
   *  layers at most once per milestone id ever (arbor.celebrate.seen.{childId})
   *  and at most once per session — the card's own session guard is checked
   *  BEFORE opening so the overlay never mounts around an empty card. */
  const observeMilestone = (item: Milestone, status: ObserveStatus) => {
    // B-LOOP-04: the one write seam (lib/milestones/observe via the context),
    // shared with Today's and the Journal's Notice cards.
    setMilestoneObservation(item.id, status);
    // V77: an answer never moves the list to another area (the default area
    // follows the first unanswered card, so it is pinned in the same render).
    if (!areaPick || areaPick.childId !== childProfile.id) setAreaPick({ childId: childProfile.id, area: listArea });
    // The card the parent just answered holds the route's one stamp while its receipt shows.
    setHeldCard({ childId: childProfile.id, id: item.id });
    if (status !== "yes" || item.checked) return;
    // P5 critic r1 (framer ruling 3): the confetti burst fires ONCE per
    // milestone id ever (a completion moment, never a repeat reward); an Undo and a
    // second "Seen it" replay nothing.
    // P5 critic r2 (P1-4, 6 Oct): ONE confetti burst only — the full-screen
    // celebration overlay covered the Seen-it strip (When? · Keep), the
    // screen's own move; the kept state is the celebration (B-LOOP-04).
    if (hasCelebrated(childProfile.id, item.id)) return;
    celebrate();
    markCelebrated(childProfile.id, item.id);
  };

  // ── Corrected age (preterm) ──────────────────────────────────────────────
  // B0: prefer months-precise value from birthDate/ageMonths over the legacy
  // whole-year field so a 9-month-old isn't compared against the 0-month band.
  // P1-NEXTLEVEL critic r2 (Law 8): every catalogue string on this tab resolves
  // its Hebrew slash forms from the profile gender, as #/development does.
  const msGender = { gender: childProfile.gender };
  const chronoMonths = ageMonthsOf(childProfile);
  const gestationalWeeks = childProfile.preterm?.gestationalWeeks;
  const corrected = correctedAge(chronoMonths, gestationalWeeks);
  const comparisonMonths = comparisonAgeMonths(chronoMonths, gestationalWeeks);
  const currentBand = bandForAgeMonths(comparisonMonths);
  // The check's own band (Screening asks exactly its items).
  const checkBand = screeningBand(comparisonMonths);
  const checkRuns = useChildCollection<{ id: string; answeredAt: string }>(childProfile.id, "screenings");
  const lastCheckAt = useMemo(() => checkRuns.items.reduce<string | null>((latest, r) => (r.answeredAt && (!latest || r.answeredAt > latest) ? r.answeredAt : latest), null), [checkRuns.items]);
  // GP-08: every count on this surface is over the child's AGE WINDOW (current
  // corrected band + one earlier — the shared lib/milestoneData helper), never
  // the whole 0–6y catalogue ("0 of 133" / "0/28" on day 0).
  const windowMilestones = useMemo(() => ageWindowMilestones(milestones, comparisonMonths), [milestones, comparisonMonths]);
  // NEXTLEVEL critic r1 (P0, B-GROWTH-35): the headline and the domain rows
  // count what the parent NOTICED, unwindowed — the same helper Growth, Care
  // and Profile read (lib/pulse noticedMilestoneCounts), so "0 noticed" here
  // can never sit beside "5 noticed" on #/development. The age window only
  // chooses which OPEN items are suggested.
  const recordCounts = useMemo(() => noticedMilestoneCounts(milestones), [milestones]);
  // NEXTLEVEL critic r1 (B-NEXTLEVEL-NEW-1i/1j): the parent's last first leads
  // the summary — the newest milestone marked "yes" that carries its date.
  const latestNoticed = useMemo(() => latestNoticedMilestone(milestones), [milestones]);
  // B-LOOP-05 — THE SHELF MAP. Every milestone sits on its parent shelf
  // (lib/shelves/registry); one Notice card per shelf from the shared
  // selector (never ahead of band, never a shelf answered today); a card the
  // parent just answered stays in place for the session as its receipt; the
  // only number is "{n} noticed" per shelf (their sum is recordCounts.noticed,
  // the count Care and Growth read).
  const noticeNow = useMemo(() => new Date(), [milestones]);
  const shelfItems = useMemo(() => groupMilestonesByShelf(milestones), [milestones]);
  const windowShelfItems = useMemo(() => groupMilestonesByShelf(windowMilestones), [windowMilestones]);
  const shelfCounts = useMemo(() => noticedByShelf(milestones), [milestones]);
  const noticedShelves = SHELF_IDS.filter((id) => shelfCounts[id] > 0).length;
  const noticePicks = useMemo(
    () => selectNextMilestonesByShelf(milestones, comparisonMonths, { perShelf: 1, total: SHELF_IDS.length, now: noticeNow }),
    [milestones, comparisonMonths, noticeNow],
  );
  const [heldNotice, setHeldNotice] = useState<Partial<Record<ShelfId, string>>>({});
  // Critic r3 (P1): the document BEFORE the answer, so Undo restores it byte-equal.
  const [beforeAnswer, setBeforeAnswer] = useState<Partial<Record<ShelfId, Milestone>>>({});
  const [changingLatest, setChangingLatest] = useState(false);
  const noticeFor = (shelf: ShelfId): Milestone | undefined => {
    const held = heldNotice[shelf];
    if (held) return milestones.find((m) => m.id === held);
    return noticePicks.find((p) => p.shelf === shelf)?.milestone;
  };
  // B-LOOP-NEW-1e (3): the map remembers in the parent's words — each shelf
  // header carries its latest kept line (verbatim, dated); nothing else on it judges.
  const observations = useObservations();
  // P5-LOOP c2 r2 (B-LOOP-NEW-2e): the family's words — the parent's notes and,
  // on Words, the child's kept quotes. The newest of the last 7 days opens the
  // map under the H1; its shelf's epigraph then shows that shelf's previous
  // line, so no sentence renders twice.
  // The headline, shelf epigraph and besideWords share the same provenance
  // gate as the reader. Imported/AI quote text never becomes a child's quote.
  const keptQuotes = useMemo(() => keptThings({ keepsakes: keepsakeCol.items }, childProfile)
    .filter(item => item.kind === "said")
    .map(item => ({ id: item.id.slice("keepsakes:".length), note: item.text, noticedOn: keptDay(item.at)! })), [keepsakeCol.items, childProfile]);
  const ownWords = useMemo(() => ownWordsByShelf(observations, behaviorLogs ?? [], keptQuotes, SHELF_IDS), [observations, behaviorLogs, keptQuotes]);
  const headerQuote = useMemo(() => {
    const since = noticeNow.getTime() - 7 * 86_400_000;
    let best: (ShelfEntryWords & { shelf: ShelfId }) | null = null;
    for (const [shelf, list] of Object.entries(ownWords) as [ShelfId, ShelfEntryWords[]][]) {
      const w = list[0];
      const at = w ? Date.parse(w.at) : NaN;
      if (w && at >= since && at <= noticeNow.getTime() + 86_400_000 && (!best || at > Date.parse(best.at))) best = { ...w, shelf };
    }
    return best;
  }, [ownWords, noticeNow]);
  const shelfWords = useMemo(() => tileWordsExcept(ownWords, headerQuote?.id), [ownWords, headerQuote]);
  // B-LOOP-NEW-1e (4): after an answer, the next open row on the SAME shelf
  // (a title only: no date, no count, no notification).
  const nextOnShelf = (shelf: ShelfId, answeredId: string): Milestone | undefined =>
    selectNextMilestones(milestones, comparisonMonths, Number.MAX_SAFE_INTEGER)
      .find((m) => m.id !== answeredId && shelfOfMilestone(m) === shelf);
  const [openShelves, setOpenShelves] = useState<Partial<Record<ShelfId, boolean>>>({});
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // P5 critic r1 (design P0): the map in ACTION order — shelves holding a
  // Notice card first, then the shelves with only their door; a shelf with no
  // catalogue row (Sleep, Family) closes the map as a quiet row with its
  // shelf-level practice (B-LOOP-08 follow-up) inside the child's window.
  const mapShelves: ShelfId[] = [
    ...SHELF_IDS.filter((id) => noticeFor(id)),
    ...SHELF_IDS.filter((id) => !noticeFor(id) && shelfItems[id].length > 0),
  ];
  // P5 critic r2 (P1-4): the route's ONE stamp sits on the first card the
  // parent has NOT answered this session; an answered (held) card keeps none.
  const stampShelf = mapShelves.find((id) => noticeFor(id) && !heldNotice[id]);
  // V77 (N-ChildList boards): the area tiles are the list's filter. The area the
  // list opens on holds the first card the parent can answer; "All" lists every
  // area. The pick is per child (a sibling never inherits it).
  const [areaPick, setAreaPick] = useState<{ childId: string; area: DomainId | "all" } | null>(null);
  const [heldCard, setHeldCard] = useState<{ childId: string; id: string } | null>(null);
  const firstArea: DomainId = stampShelf ? shelfDef(stampShelf).domain : mapShelves[0] ? shelfDef(mapShelves[0]).domain : DOMAIN_IDS[0];
  const listArea: DomainId | "all" = areaPick && areaPick.childId === childProfile.id ? areaPick.area : firstArea;
  const pickArea = (area: DomainId | "all") => {
    setAreaPick({ childId: childProfile.id, area });
    if (query || searchOpen) { setQuery(""); setSearchOpen(false); }
  };
  const inArea = (shelf: ShelfId) => listArea === "all" || shelfDef(shelf).domain === listArea;
  const isSeenIt = (m: Milestone) => m.observationStatus === "yes" || (!m.observationStatus && m.checked === true);
  /** The area's cards: what to notice next (the shelf's Notice card, then the
   *  rest of its around-now and own rows not yet Seen), then every Seen it,
   *  oldest first by its day. Order is the record's, never a ranking. */
  const gridCards = useMemo(() => {
    const out: { m: Milestone; shelf: ShelfId; kind: "next" | "seen"; pick: boolean }[] = [];
    for (const shelf of SHELF_IDS.filter(inArea)) {
      const pick = noticeFor(shelf);
      const bands = shelfBands(shelfItems[shelf], currentBand.months);
      const around = bands.filter((b) => b.current || b.months === -1).flatMap((b) => b.items);
      if (pick) out.push({ m: pick, shelf, kind: "next", pick: true });
      for (const m of around) if (m.id !== pick?.id && !isSeenIt(m)) out.push({ m, shelf, kind: "next", pick: false });
    }
    const seen: typeof out = [];
    for (const shelf of SHELF_IDS.filter(inArea)) {
      for (const m of shelfItems[shelf]) if (isSeenIt(m) && !out.some((c) => c.m.id === m.id)) seen.push({ m, shelf, kind: "seen", pick: false });
    }
    seen.sort((a, b) => (Date.parse(a.m.observationUpdatedAt ?? "") || 0) - (Date.parse(b.m.observationUpdatedAt ?? "") || 0));
    return [...out, ...seen];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listArea, shelfItems, noticePicks, heldNotice, milestones, currentBand.months]);
  const gridIds = useMemo(() => new Set(gridCards.map((c) => c.m.id)), [gridCards]);
  // The route's ONE stamp: on the card the parent just answered while it is held
  // (its receipt, When?, Keep and Undo are the next move), otherwise on the first
  // card in the grid the parent has not answered.
  const heldId = heldCard && heldCard.childId === childProfile.id && gridIds.has(heldCard.id) ? heldCard.id : null;
  const gridStampId = heldId ?? gridCards.find((c) => c.kind === "next" && !c.m.observationStatus && !c.m.checked && !(c.pick && heldNotice[c.shelf]))?.m.id ?? null;
  const allCount = useMemo(() => SHELF_IDS.reduce((n, shelf) => n + shelfItems[shelf].length, 0), [shelfItems]);
  const quietWindow = milestoneAgeWindow(comparisonMonths);
  const quietPractices = renderablePractices();
  const quietShelves = SHELF_IDS.filter((id) => shelfItems[id].length === 0).map((shelf) => ({
    shelf,
    practice:
      quietPractices.find((p) => {
        if (p.milestoneId !== null || p.shelf !== shelf) return false;
        const band = bandForAgeMonths(p.ageMonths).months;
        return band <= quietWindow.currentBandMonths && band >= quietWindow.earlierBandMonths;
      }) ?? null,
  }));

  const [showGestation, setShowGestation] = useState(false);
  const [gestationDraft, setGestationDraft] = useState<string>(gestationalWeeks ? String(gestationalWeeks) : "");
  const [savingGestation, setSavingGestation] = useState(false);

  const saveGestation = async (weeks: number | null) => {
    setSavingGestation(true);
    try {
      await updateChild(childProfile.id, {
        preterm: weeks && weeks < 40 && weeks > 0 ? { gestationalWeeks: weeks } : undefined,
      });
      setShowGestation(false);
    } finally {
      setSavingGestation(false);
    }
  };

  const explain = async (item: Milestone) => {
    if (explanations[item.id] || explainFailed[item.id]) {
      setExplanations((p) => {
        const n = { ...p };
        delete n[item.id];
        return n;
      });
      setExplainFailed((p) => ({ ...p, [item.id]: false }));
      return;
    }
    setExplaining((p) => ({ ...p, [item.id]: true }));
    setExplainFailed((p) => ({ ...p, [item.id]: false }));
    try {
      // Wave-T (lane A/T): the inline explainer uses the dedicated explain
      // route — never the chat route, the heaviest in the app — and renders
      // the STRUCTURED fields (explanation, then one "try today" step under
      // its own heading). Same body shape as ArborContext.explainViaApi.
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({
          childProfile,
          subject: `The developmental milestone "${item.title}"`,
          // UND-8 — months-precise for under-24-month children ("a 9-month-old",
          // never "a 0-year-old"); the B0 chronoMonths spine is the source.
          // Pre-review R05: corrected age, no "typical age" ask, the sourced
          // sentence as the only age text the model may repeat.
          details: explainMilestonePrompt(item.title, comparisonMonths, milestoneAgeLine(item, t)),
          language: getAiLanguage(),
        }),
      });
      // B-ASKJB-49: the route's crisis screen answered 409 (a parent-added
      // title can carry crisis words): the slot shows the crisis card.
      if (res.status === 409) {
        setExplanations((p) => ({ ...p, [item.id]: { explanation: "", tryToday: "", escalation: true } }));
        return;
      }
      if (!res.ok) throw new Error("fail");
      const data = await res.json();
      const answer: ExplainAnswer = {
        explanation: String(data?.explanation ?? "").trim(),
        tryToday: String(data?.tryToday ?? "").trim(),
      };
      if (isEmptyExplainAnswer(answer)) throw new Error("empty");
      setExplanations((p) => ({ ...p, [item.id]: answer }));
    } catch {
      // GP-23: an honest, translated failure state rendered by the card
      // below — never a markdown heading masquerading as guidance.
      setExplainFailed((p) => ({ ...p, [item.id]: true }));
    } finally {
      setExplaining((p) => ({ ...p, [item.id]: false }));
    }
  };
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDomain, setNewDomain] = useState<DevelopmentalDomainId>(domainOptions[0].id as DevelopmentalDomainId);

  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addCustomMilestone(newTitle.trim(), newDomain);
    setNewTitle("");
    setShowAdd(false);
  };

  // All saved-note paths use one row. The write-capable collection retains
  // every note/photo/editor; only verified parent-seen pairs gain Send.
  const renderKeepsake = (item: Milestone) => keepsakes[item.id] ? (
    <MilestoneKeptNote
      note={keepsakes[item.id]}
      item={keptNotes.rows.get(item.id)}
      childName={firstName}
      scope={keptNotes.scope}
      disabled={keptNotes.disabled}
      beforeExport={keptNotes.beforeExport}
      onEdit={() => setKeepsakeFor(item.id)}
    />
  ) : null;

  const renderItem = (item: Milestone) => (
    <div
      key={item.id}
      className="p-3 rounded-xl transition"
      style={item.checked ? { background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)" } : { background: "var(--arbor-paper-elevated)", border: "1px solid var(--arbor-rule)" }}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full" style={{ background: item.checked ? "var(--arbor-green-soft)" : "var(--arbor-paper-deep)", color: item.checked ? "var(--arbor-green-ink)" : "var(--arbor-muted)" }}><Icon name={item.checked ? "check" : item.observationStatus === "not_sure" ? "question_mark" : "remove"} size={14} /></span>
        <div className="space-y-0.5 flex-1">
          {/* B-GROWTH-11 — catalogue text resolves by stable id in the page
              language (the stored doc carries the English seed); a parent's
              own milestone keeps the parent's words. */}
          <span className="font-bold block" style={{ color: item.checked ? "var(--arbor-green-ink)" : "var(--arbor-ink)" }}>{milestoneText(item, "title", t, msGender)}</span>
          <span className="text-[12px] block leading-relaxed" style={{ color: "var(--arbor-muted)" }}>{milestoneText(item, "desc", t, msGender)}</span>
          {item.skillLooksLike && (
            <span className="text-[12px] block leading-relaxed" style={{ color: "var(--arbor-muted)" }}>
              <span className="font-bold" style={{ color: "var(--arbor-green-ink)" }}>{t("ms.looksLike")} </span>
              {milestoneText(item, "looks", t, msGender)}
            </span>
          )}
          {/* UND-7 — governed example-media slot (AR-CAP-08/AR-CONT-07). FAIL-CLOSED:
              renders only a fully governed record (missing reviewer/rightsRef →
              never renders — isRenderableMilestoneMedia mirrors the AR-CONT-01
              gate) in the viewer's locale. Ships with ZERO media entries, so prod
              stays visually unchanged until licensed media (Guy-gated, GD-8) lands. */}
          {isRenderableMilestoneMedia(item.exampleMedia) && item.exampleMedia.locale === uiLang && (
            <figure className="mt-2 overflow-hidden rounded-xl" style={{ border: "1px solid var(--arbor-rule)", background: "var(--arbor-paper-deep)" }}>
              {item.exampleMedia.kind === "video" ? (
                <video src={item.exampleMedia.src} controls playsInline preload="metadata" className="w-full max-h-56" aria-label={item.exampleMedia.alt} />
              ) : (
                <img src={item.exampleMedia.src} alt={item.exampleMedia.alt} loading="lazy" className="w-full max-h-56 object-cover" />
              )}
              <figcaption className="px-3 py-1.5 text-[12px] leading-relaxed" style={{ color: "var(--arbor-muted)" }}>
                <span className="font-bold" style={{ color: "var(--arbor-green-ink)" }}>{t("ms.mediaExample")}</span>
                {" · "}
                {t("ms.mediaCredit")} {item.exampleMedia.credit}
              </figcaption>
            </figure>
          )}
          {/* UND-1 — observation labels resolve through i18n keys (were inline ternaries).
              GP-10 — "Yes" answered a question nobody asked; the act is noticing
              something for the FIRST TIME, so the control says "Seen it" and the
              group label says what marking means.
              GP-12 — min-h-11 (44px): this is the surface's primary move, and a
              mis-tap between "Not sure" and "Not yet" changes what monitoring
              counts as an answer (lib/monitoring.ts isMilestoneAnswered). */}
          {/* P5 critic r1 (P1-2): ONE answer grammar on the route — the Notice
              card's answers (yes · not_yet · not_sure, 44 px, "Seen it"
              outlined), never the old 11 px trio in another order.
              B-DESIGN-03: as the ONE segmented control (SegmentedAnswers). */}
          <SegmentedAnswers
            selected={item.observationStatus ?? (item.checked ? "yes" : null)}
            onAnswer={(status) => observeMilestone(item, status)}
            ariaLabel={tGCare(uiLang, "elev.gcare.ms.observePrompt")}
            className="mt-2"
          />
          {item.observationStatus === "not_sure" && <p className="pt-1 text-[12px] leading-relaxed" style={{ color: "var(--arbor-muted)" }}>{t("ms.observeNotSureHint")}</p>}
          <div className="flex items-center gap-2 flex-wrap pt-1">
            {/* GP-10 — `observationUpdatedAt` has been written on every mark since
                ArborContext setMilestoneObservation, but nothing ever rendered it:
                a milestone without a date is a checkbox, with one it is a keepsake
                ("First steps — 14 Aug"). Dates only; the chip never grades. */}
            {item.checked && (
              <span data-testid="ms-noticed-chip" className="text-[12px] font-extrabold px-1.5 py-0.5 rounded" style={{ color: "var(--arbor-green-ink)", background: "var(--arbor-green-soft)" }}>
                {item.observationUpdatedAt
                  ? tGCare(uiLang, "elev.gcare.ms.noticedOn", { date: fmtDayV10(item.observationUpdatedAt, uiLang) })
                  : tGCare(uiLang, "elev.gcare.ms.noticedUndated")}
              </span>
            )}
            {item.custom && <span className="text-[12px] font-bold px-1.5 py-0.5 rounded" style={{ color: "var(--arbor-peach-ink)", background: "var(--arbor-peach-soft)" }}>{t("ms.custom")}</span>}
            {item.custom && (
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); setConfirmDeleteId(null); setRenameDraft(item.title); setRenamingId(item.id); }}
                aria-label={t("aria.renameCustomMilestone")}
                className="min-h-11 text-[12px] transition"
                style={{ color: "var(--arbor-muted)" }}
              >
                <Icon name="edit" size={11} />
              </button>
            )}
            {item.custom && (
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); setRenamingId(null); setConfirmDeleteId(item.id); }}
                aria-label={t("aria.deleteCustomMilestone")}
                className="min-h-11 text-[12px] transition"
                style={{ color: "var(--arbor-muted)" }}
              >
                <Icon name="delete" size={11} />
              </button>
            )}
            {item.references?.map((r, i) => (
              <a key={i} href={r.url} target="_blank" rel="noreferrer" className="text-[12px] font-bold flex items-center gap-0.5" style={{ color: "var(--arbor-sky-ink)" }}>
                {r.label} <Icon name="open_in_new" size={11} />
              </a>
            ))}
            {!item.custom && DOMAIN_REFERENCES[item.domain] && (
              <a
                href={DOMAIN_REFERENCES[item.domain].url}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-[12px] font-bold flex items-center gap-0.5"
                style={{ color: "var(--arbor-sky-ink)" }}
              >
                {t(DOMAIN_REFERENCE_LABEL_KEY(item.domain))} <Icon name="open_in_new" size={11} />
              </a>
            )}
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); void explain(item); }}
              disabled={explaining[item.id]}
              className="min-h-11 text-[12px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 transition"
              style={{ color: "var(--arbor-green-ink)", background: "var(--arbor-green-soft)" }}
            >
              {explaining[item.id] ? <Icon name="progress_activity" size={11} className="animate-spin" /> : <Icon name="menu_book" size={11} />}
              {explanations[item.id] || explainFailed[item.id] ? t("ms.hide") : t("ms.explain")}
            </button>
            {/* B-GROWTH-12 — ONE AI door per milestone: a keyed seed in the page
                language, no fixed lens (the /explain route above stays). */}
            <button
              type="button"
              data-testid="ms-ask-arbor"
              onClick={(e) => { e.preventDefault(); askAboutMilestone(item); }}
              className="min-h-11 text-[12px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 transition"
              style={{ color: "var(--arbor-ink)", background: "var(--arbor-paper-deep)" }}
            >
              <Icon name="forum" size={11} />
              {t("ms.askArbor")}
            </button>
            {/* LL-A3 — one tap from a milestone to its "why this matters" read */}
            {(() => {
              const read = bestCardForDomain(LEARN_CARDS, item.domain, ageYearsFromProfile(childProfile));
              if (!read) return null;
              return (
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); requestLearnRead({ cardId: read.id, source: "milestone" }); }}
                  className="min-h-11 text-[12px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 transition"
                  style={{ color: "var(--arbor-lav-ink)", background: "var(--arbor-lav-soft)" }}
                >
                  <Icon name="local_library" size={11} />
                  {t("learn.whyMatters")}
                </button>
              );
            })()}
          </div>
          {/* GP-31 — the keepsake. `observationUpdatedAt` records the day the
              parent PRESSED the button; this records what they actually saw,
              on the day it happened, in their own words. New notes are offered
              once marked; an existing note stays editable after a correction.
              A photo is optional; the note and the date are the
              whole thing. Descriptive record only: no score, no comparison. */}
          {(item.checked || keepsakes[item.id]) && (
            <div className="pt-2">
              {keepsakes[item.id] ? (
                <>{renderKeepsake(item)}{receiptUnder("keepsake", item.id)}</>
              ) : (
                <button
                  type="button"
                  data-testid="ms-keepsake-add"
                  aria-label={t("elev.waveR.keepsake.aria")}
                  onClick={(e) => { e.preventDefault(); setKeepsakeFor(item.id); }}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-bold"
                  style={{ color: "var(--arbor-lav-ink)", background: "var(--arbor-lav-soft)" }}
                >
                  <Icon name="bookmark_add" size={13} fill={1} /> {t("elev.waveR.keepsake.add")}
                </button>
              )}
            </div>
          )}
          {/* UND-8 — inline rename form (the gestation form is the pattern):
              in-app, translated, themed — no native window.prompt. */}
          {item.custom && renamingId === item.id && (
            <form
              onSubmit={(e) => { e.preventDefault(); const nt = renameDraft.trim(); if (nt) updateMilestoneTitle(item.id, nt); setRenamingId(null); }}
              className="flex flex-col sm:flex-row gap-2 items-stretch pt-2"
            >
              <input
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                aria-label={t("aria.renameCustomMilestone")}
                className="flex-1 rounded-xl px-3 py-2 text-sm focus:outline-none"
                style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
              />
              <button type="submit" className="min-h-11 text-white font-extrabold text-xs px-4 py-2 rounded-xl transition" style={{ background: "var(--arbor-clay)" }}>{t("ms.renameSave")}</button>
              <button type="button" onClick={() => setRenamingId(null)} className="min-h-11 text-xs px-2" style={{ color: "var(--arbor-muted)" }}>{t("ms.cancel")}</button>
            </form>
          )}
          {/* UND-8 — inline delete confirm row — no native window.confirm. */}
          {item.custom && confirmDeleteId === item.id && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <span className="text-[12px] font-bold" style={{ color: "var(--arbor-ink)" }}>{t("ms.deleteConfirm")}</span>
              <button type="button" onClick={() => { deleteMilestone(item.id); setConfirmDeleteId(null); }} className="min-h-11 text-xs font-extrabold px-3 py-1.5 rounded-xl text-white" style={{ background: "var(--arbor-clay-deep)" }}>{t("ms.deleteYes")}</button>
              <button type="button" onClick={() => setConfirmDeleteId(null)} className="min-h-11 text-xs px-2" style={{ color: "var(--arbor-muted)" }}>{t("ms.cancel")}</button>
            </div>
          )}
        </div>
        {item.checked && (
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Memory portrait — a quiet reminder this is a moment in the child's record. */}
            <HeroAvatar size={28} animate={false} ring={false} className="flex-shrink-0" />
            <button type="button" onClick={(e) => { e.preventDefault(); celebrate(); }} title={t("elev.growthTruth.ms.celebrate")} className="min-h-11 transition" style={{ color: "var(--arbor-peach-ink)" }}>
              <Icon name="celebration" size={16} />
            </button>
          </div>
        )}
      </div>
      <AnimatePresence initial={false}>
        {(explanations[item.id] || explainFailed[item.id]) && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            {/* GP-23 — the answer a parent reads WHILE marking a milestone.
                Structure (the /api/explain contract's explanation + one "try
                today" step), provenance (the why-line names what it was
                written from), a door to the Trust Center, and ONE tap to keep
                it in the child's record. Failure is its own honest, translated
                state — not a markdown heading pretending to be guidance. */}
            <div data-testid={`ms-explain-${item.id}`} className="mt-2 p-3 rounded-xl text-[12px] leading-relaxed select-text" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule)" }}>
              {explanations[item.id]?.escalation ? (
                <UrgentSupport testId="ms-explain-urgent-support" requestLang={aiLang} lead={t("elev.safety.paused")} onSafety={() => setActiveTab("safety")} className="min-w-0 t-sm leading-relaxed text-[var(--arbor-ink)]" />
              ) : explainFailed[item.id] ? (
                <div data-testid="ms-explain-error">
                  <p className="text-[12px] font-extrabold" style={{ color: "var(--arbor-ink)" }}>{t("elev.waveR.ms.explain.error.title")}</p>
                  <p className="mt-1" style={{ color: "var(--arbor-muted)" }}>{t("elev.waveR.ms.explain.error.body")}</p>
                  <button
                    type="button"
                    onClick={(e) => { e.preventDefault(); setExplainFailed((prev) => ({ ...prev, [item.id]: false })); void explain(item); }}
                    className="mt-2 min-h-11 text-[12px] font-extrabold"
                    style={{ color: "var(--arbor-green-ink)" }}
                  >
                    {t("err.retry")}
                  </button>
                </div>
              ) : (
                <>
                  <ExplainAnswerBlock answer={explanations[item.id]} tryTodayLabel={t("explain.tryToday")} className="space-y-1.5" />
                  <ContentActionBar
                    variant="inline"
                    surface="milestone-explain"
                    why={firstName
                      ? t("elev.waveR.ms.explain.why", { name: firstName })
                      : t("elev.waveR.ms.explain.whyGeneric")}
                    trustLink
                    className="mt-2.5"
                    actions={[
                      { verb: "save", label: t("elev.waveR.ms.explain.keep"), icon: "bookmark_add", onClick: () => explainKept(item.id, keepBehaviorInsight(`${milestoneText(item, "title", t, msGender)} — ${explainAnswerText(explanations[item.id], t("explain.tryToday"))}`)) },
                    ]}
                  />
                  {receiptUnder("explain", item.id)}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  /** P5 critic r2 (P1-1 / P2-3): a door or search row IS a Notice row — the
   *  same answers, receipt, When?, Keep and Undo as the shelf's card, the
   *  answer already given shown as selected. A parent-added row keeps its own
   *  controls (rename / delete live only there). */
  const [beforeRow, setBeforeRow] = useState<Record<string, Milestone>>({});
  const renderRow = (m: Milestone, shelf: ShelfId, answersAttrs?: Record<string, string>, asCard = false) =>
    m.custom ? renderItem(m) : (
      <React.Fragment key={m.id}>
      <NoticeCard
        key={m.id}
        milestone={m}
        shelf={shelf}
        gender={childProfile.gender}
        childName={firstName}
        variant="row"
        hideShelf
        answers="segmented"
        answersAttrs={answersAttrs}
        heldAttrs={answersAttrs}
        /* V77 list card: a stored answer shows as the pressed answer; the
           receipt, When? and Keep follow the parent's own answer, as before. */
        initialPhase={asCard ? "ask" : undefined}
        selected={m.observationStatus ?? (m.checked ? "yes" : null)}
        onAnswer={(status) => {
          setBeforeRow((p) => ({ ...p, [m.id]: m }));
          observeMilestone(m, status);
        }}
        onUndo={() => {
          const previous = beforeRow[m.id];
          if (previous) restoreMilestone(previous);
        }}
        onWhen={(when) => setMilestoneObservation(m.id, "yes", { when })}
        onKeepQuote={(note) => saveKeepsake({ milestoneId: m.id, note, noticedOn: localDay(new Date()) })}
        onKeepPhoto={() => setKeepsakeFor(m.id)}
      />
      {renderKeepsake(m)}
      </React.Fragment>
    );

  /** B-LOOP-05 / P5 critic r2 (P0-3, 6 Oct) — one shelf behind its door, with
   *  NO age label anywhere: "Around now" (the child's band, Notice rows),
   *  "Earlier" (a closed disclosure, the same rows) and "Coming next" (a
   *  closed disclosure, titles only — read, never tick). The only age text a
   *  row carries is its own sourced sentence (milestoneAgeLine). */
  const renderShelfBands = (shelf: ShelfId, inGrid = false) => {
    const bands = shelfBands(shelfItems[shelf], currentBand.months);
    const skip = noticeFor(shelf)?.id;
    // V77 list: the around-now and own rows (and every Seen it) are the area
    // grid's cards above; the door keeps what the grid does not show.
    const inCard = (m: Milestone) => inGrid && gridIds.has(m.id);
    const now = bands.filter((b) => b.current).flatMap((b) => b.items).filter((m) => m.id !== skip && !inCard(m));
    const earlier = bands.filter((b) => !b.current && !b.later && b.months !== -1).flatMap((b) => b.items).filter((m) => m.id !== skip && !inCard(m)).reverse();
    const next = bands.filter((b) => b.later).flatMap((b) => b.items).filter((m) => !inCard(m));
    const own = bands.filter((b) => b.months === -1).flatMap((b) => b.items).filter((m) => !inCard(m));
    const group = "t-sm font-semibold";
    return (
      <div className="space-y-3">
        {now.length > 0 && (
          <div data-testid="ms-shelf-band" data-band="now" className="space-y-1">
            <p className={group} style={{ color: "var(--arbor-ink)" }}>{t("ms.currentBand")}</p>
            {now.map((m) => renderRow(m, shelf))}
          </div>
        )}
        {earlier.length > 0 && (
          <details data-testid="ms-shelf-band" data-band="earlier" className="group">
            <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-1.5 ${group}`} style={{ color: "var(--arbor-ink-soft)" }}>
              {t("elev.loop.shelf.earlier")}
              <Icon name="expand_more" size={18} className="group-open:rotate-180" />
            </summary>
            <div className="space-y-1">{earlier.map((m) => renderRow(m, shelf))}</div>
          </details>
        )}
        {next.length > 0 && (
          <details data-testid="ms-shelf-band" data-band="next" className="group">
            <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-1.5 ${group}`} style={{ color: "var(--arbor-ink-soft)" }}>
              {t("elev.loop.shelf.next")} · {t("elev.loop.shelf.later")}
              <Icon name="expand_more" size={18} className="group-open:rotate-180" />
            </summary>
            <ul className="space-y-1.5">
              {next.map((m) => (
                <li key={m.id} data-testid="ms-later-item" className="t-sm leading-snug" style={{ color: "var(--arbor-ink-soft)" }}>
                  {milestoneText(m, "title", t, msGender)}
                  {renderKeepsake(m)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {own.length > 0 && (
          <div data-testid="ms-shelf-band" data-band="own" className="space-y-2">
            <p className={group} style={{ color: "var(--arbor-ink)" }}>{t("elev.loop.shelf.own")}</p>
            {own.map((m) => renderRow(m, shelf))}
          </div>
        )}
      </div>
    );
  };

  /** B-LOOP-05 — word search across shelves: the page-language catalogue
   *  text and the stored words (a parent-added row keeps its own). */
  /** B-LOOP-05 — the shelf's ONE Notice card (held in place once answered, its
   *  Undo restoring the document byte-equal, the next title on the same shelf
   *  after an answer); in the V77 list it is a card in the area grid. */
  const renderPick = (card: Milestone, shelf: ShelfId, answersAttrs?: Record<string, string>) => (
    <>

                        <NoticeCard
                          key={card.id}
                          milestone={card}
                          shelf={shelf}
                          gender={childProfile.gender}
                          childName={firstName}
                          variant="row"
                          hideShelf
                          answersAttrs={answersAttrs}
                          heldAttrs={answersAttrs}
                          onAnswer={(status) => {
                            setHeldNotice((p) => ({ ...p, [shelf]: card.id }));
                            setBeforeAnswer((p) => ({ ...p, [shelf]: card }));
                            observeMilestone(card, status);
                          }}
                          onUndo={() => {
                            const previous = beforeAnswer[shelf];
                            if (previous) restoreMilestone(previous);
                          }}
                          onWhen={(when) => setMilestoneObservation(card.id, "yes", { when })}
                          onKeepQuote={(note) => saveKeepsake({ milestoneId: card.id, note, noticedOn: localDay(new Date()) })}
                          onKeepPhoto={() => setKeepsakeFor(card.id)}
                          answers="segmented"
                          /* c2 r2 (B-LOOP-NEW-2f): "Seen it" is filed next to the shelf's newest kept line */
                          besideWords={ownWords[shelf]?.[0]?.text ?? null}
                        />
                        {renderKeepsake(card)}
                        {heldNotice[shelf] === card.id && (() => {
                          const next = nextOnShelf(shelf, card.id);
                          return next ? (
                            <p data-testid="ms-shelf-next" className="mt-1 t-sm" style={{ color: "var(--arbor-ink-soft)" }}>
                              {t("elev.loop.ms.nextOn", { shelf: shelfLabel(shelf, t), title: milestoneText(next, "title", t, msGender) })}
                            </p>
                          ) : null;
                        })()}
                        
    </>
  );
  const searchText = (m: Milestone): string[] => [milestoneText(m, "title", t, msGender), milestoneText(m, "looks", t, msGender), m.title, m.skillLooksLike ?? ""];
  const searchHits = query.trim()
    ? SHELF_IDS.map((shelf) => ({ shelf, items: shelfItems[shelf].filter((m) => matchesMilestoneQuery(searchText(m), query)) })).filter((g) => g.items.length > 0)
    : null;
  const isLaterItem = (m: Milestone): boolean => typeof m.ageMonths === "number" && bandForAgeMonths(m.ageMonths).months > currentBand.months;

  // B-GROWTH-08: the honest destination. This used to seed an ENGLISH coach
  // prompt and a lens, then navigate to Daily Play (not Ask), so the prompt sat
  // unused — and the copy promised a quest in the child's world that was never
  // written. It now opens Daily Play and nothing else.
  // B-GROWTH-12 — the ONE "Ask Arbor about this" seed: title, the child's
  // first name and the milestone's age label, all in the page language.
  const askSeedName = (childProfile.name || "").split(" ")[0];
  const askAboutMilestone = (item: Milestone) =>
    seedCoach({
      prompt: t("seed.milestone.ask", {
        title: milestoneText(item, "title", t, msGender),
        name: askSeedName,
        band: typeof item.ageMonths === "number" ? ageLabelForMonths(item.ageMonths, t) : milestoneAgeGroupText(item, t),
      }),
      source: "milestone-ask",
    });
  const askAboutShelf = (shelf: ShelfId) =>
    seedCoach({
      prompt: t("seed.milestone.ask", {
        title: shelfLabel(shelf, t),
        name: askSeedName,
        band: ageLabelForMonths(comparisonMonths, t),
      }),
      source: "milestone-ask",
    });

  const openPlayIdeas = () => {
    setActiveTab("daily-play");
  };

  const firstName = (childProfile.name || "").split(" ")[0];
  /* B-DESIGN-03 (product c2.r3 P2-3): ONE quote pair per locale for the
     family's words on this route — ״…״ in Hebrew, “…” in English. */
  const quoted = (text: string) => t("elev.loop.ms.quoted", { text });
  // P5-LOOP c2 r1: the rail exists only for the under-2 lead.
  const hasRail = comparisonMonths < 24;
  // The first card the parent can answer (the route's stamp) — named by the first-open lede.
  const firstCard = stampShelf ? noticeFor(stampShelf) : undefined;
  /* B1 — under-2 reassurance lead: name the current stage, no checklist
     framing (it led a side rail; in the V77 list it opens the area's stage). */
  const underTwoLead = (
    <div data-testid="ms-under-two" className="msl-lead rounded-xl p-3.5" style={{ background: "var(--arbor-green-soft)" }}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[12px] uppercase font-extrabold tracking-wider" style={{ color: "var(--arbor-green-ink)" }}>{t("ms.rightNow")}</span>
                              <span className="text-lg" style={{ fontFamily: "var(--font-editorial)", color: "var(--arbor-ink)" }}>{milestoneBandLabel(currentBand.months, t)}</span>
                              {corrected.applied && (
                                <span className="text-[12px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ color: "var(--arbor-green-ink)", background: "var(--arbor-paper-elevated)" }}>
                                  {t("ms.correctedBadge")} · {corrected.correctedMonths}m
                                </span>
                              )}
                            </div>
                            <p className="text-[12px] leading-relaxed mt-1.5" style={{ color: "var(--arbor-ink)" }}>{t("ms.rightNowBody")}</p>
                          </div>
  );
  const shelfMap = (
          <div data-testid="ms-shelf-map" className={`${cardCls} min-w-0 p-4 sm:p-6`}>
            {/* B-DESIGN-03: at 375 the jump rail above IS the map's heading
                (the first answers stay above the fold); the h2 keeps the outline,
                names the rail, and prints from sm up. */}
            {/* V77: the chosen area names the stage; the search and "All" sit beside it. */}
            <div className="msl-top">
            <div className="msl-head">
              {listArea !== "all" && <span className="tg" aria-hidden="true"><Icon name={DOMAIN_ICONS[listArea]} size={22} /></span>}
              <h2 id="ms-map-title" className="msl-tt">{listArea === "all" ? t("elev.loop.shelfMap.title") : domainName(listArea, t)}</h2>
            </div>
            <MilestoneKeptStatus history={keptNotes} />
            {(desk || searchOpen || !!query) && <div className="msl-tools">
              <label className="field-pill msl-search flex min-h-11 items-center gap-2 rounded-xl ps-3 pe-1">
                <Icon name="search" size={18} style={{ color: "var(--arbor-muted)" }} />
                <input
                  data-testid="ms-search"
                  type="search"
                  dir="auto"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("elev.loop.search.placeholder")}
                  aria-label={t("elev.loop.search.label")}
                  className="field-bare min-h-11 min-w-0 flex-1 bg-transparent t-base focus:outline-none"
                  style={{ color: "var(--arbor-ink)" }}
                />
                {query && (
                  <button type="button" onClick={() => setQuery("")} aria-label={t("elev.loop.search.clear")} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg" style={{ color: "var(--arbor-muted)" }}>
                    <Icon name="close" size={18} />
                  </button>
                )}
              </label>
              {desk && <button type="button" className={`chip msl-all min-h-11${listArea === "all" ? " on" : ""}`} data-testid="ms-area-all" aria-pressed={listArea === "all"} onClick={() => pickArea(listArea === "all" ? firstArea : "all")}>
                {v10.allAreas} <b className="arbor-num">{allCount}</b>
              </button>}
            </div>}
            </div>
            {hasRail && underTwoLead}

            {searchHits ? (
              <div data-testid="ms-search-results" className="mt-4 space-y-4">
                {searchHits.length === 0 && (
                  <p className="t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.loop.search.empty", { q: query.trim() })}</p>
                )}
                {searchHits.map((g) => (
                  <div key={g.shelf} className="space-y-2">
                    <p className="t-sm font-semibold" style={{ color: "var(--arbor-muted)" }}>{shelfLabel(g.shelf, t)}</p>
                    {/* P5 critic r2 (P2-3): the shelf's own Notice item is never answered twice. */}
                    {g.items.filter((m) => m.id !== noticeFor(g.shelf)?.id).map((m) =>
                      isLaterItem(m) ? (
                        <div key={m.id} data-testid="ms-search-later" className="t-sm leading-snug" style={{ color: "var(--arbor-ink-soft)" }}>
                          {milestoneText(m, "title", t, msGender)}
                          {renderKeepsake(m)}
                        </div>
                      ) : (
                        renderRow(m, g.shelf)
                      ),
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-1">
                <ul className="msl-grid" data-testid="ms-area-grid" role="list">
                  {gridCards.map(({ m, shelf, kind, pick }) => {
                    const stamp = m.id === gridStampId ? { "data-primary-move": "notice-milestone" } : undefined;
                    const at = kind === "seen" ? m.observationUpdatedAt : undefined;
                    return (
                      <li key={m.id} className={`msl-card ${kind}`} data-testid="ms-card" data-milestone={m.id} data-state={kind}>
                        <p className="msl-chip" data-testid="ms-card-chip">
                          <span aria-hidden="true"><Token kind="moment" size="sm" state={kind === "seen" ? undefined : "ai"} label={kind === "seen" ? t(NOTICE_ANSWER_KEYS.yes) : v10.nextToNotice} /></span>
                          <b>{kind === "seen" ? t(NOTICE_ANSWER_KEYS.yes) : v10.nextToNotice}</b>
                          {at && <span> · <time dateTime={at}>{fmtDayV10(at, uiLang)}</time></span>}
                        </p>
                        {pick ? renderPick(m, shelf, stamp) : renderRow(m, shelf, stamp, true)}
                        {!m.custom && <EarlierLater milestone={m} milestones={milestones} gender={childProfile.gender ?? null} />}
                      </li>
                    );
                  })}
                </ul>
                {/* P5 critic r1 (design P0): shelves in ACTION order — the
                    shelves holding a Notice card first, then the shelves with
                    only their door; the shelves with no catalogue row close
                    the map as quiet rows (framer ruling 2). */}
                {mapShelves.filter(inArea).map((shelf, i) => {
                  const card = noticeFor(shelf);
                  const n = shelfCounts[shelf];
                  const open = Boolean(openShelves[shelf]);
                  return (
                    <section
                      key={shelf}
                      id={`ms-at-${shelf}`}
                      tabIndex={-1}
                      data-testid="ms-shelf"
                      data-shelf={shelf}
                      aria-labelledby={`ms-shelf-${shelf}`}
                      className="scroll-mt-24 py-3 focus:outline-none"
                      style={i === 0 ? undefined : { borderTop: "1px solid var(--arbor-rule)" }}
                    >
                      {/* B-DESIGN-03: the row group leads with its 44 px duotone
                          glyph (the same tint whatever the shelf holds) and a section
                          head — display title + hairline; the count is text at the end. */}
                      <div className="flex items-center gap-3">
                        <ShelfGlyph shelf={shelf} />
                        <SectionHead as="h3" id={`ms-shelf-${shelf}`} title={shelfLabel(shelf, t)} className="min-w-0 flex-1" />
                        {n > 0 && (
                          <span data-testid="ms-shelf-count" className="arbor-num t-sm whitespace-nowrap" style={{ color: "var(--arbor-muted)" }}>
                            {t(n === 1 ? "elev.loop.shelf.noticed.one" : "elev.loop.shelf.noticed", { n })}
                          </span>
                        )}
                      </div>
                      {shelfWords[shelf] && (
                        <p data-testid="ms-shelf-epigraph" className="mt-2 truncate border-s-2 ps-3 t-sm leading-snug" style={{ borderColor: "var(--arbor-ink)", fontFamily: "var(--font-editorial)", color: "var(--arbor-ink-soft)" }} title={shelfWords[shelf]!.text}>
                          <span dir="auto">{quoted(shelfWords[shelf]!.text)}</span>
                          <span style={{ fontFamily: "var(--font-sans)", color: "var(--arbor-muted)" }}> · <bdi>{shelfDayLabel(shelfWords[shelf]!.at, noticeNow, uiLang === "he" ? "he" : "en")}</bdi></span>
                        </p>
                      )}
                      {!card && windowShelfItems[shelf].length === 0 ? (
                        <p className="mt-2 t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.loop.shelf.noneNow")}</p>
                      ) : null}
                      <button
                        type="button"
                        data-testid="ms-shelf-door"
                        aria-expanded={open}
                        onClick={() => setOpenShelves((p) => ({ ...p, [shelf]: !p[shelf] }))}
                        className="inline-flex min-h-11 items-center gap-1.5 t-sm font-semibold"
                        style={{ color: "var(--arbor-ink-soft)" }}
                      >
                        {t(open ? "elev.loop.shelf.doorClose" : "elev.loop.shelf.door")}
                        <Icon name="expand_more" size={18} style={{ transform: open ? "rotate(180deg)" : undefined }} />
                      </button>
                      {open && (
                        <div className="mt-2 space-y-3">
                          {renderShelfBands(shelf, true)}
                          <button
                            type="button"
                            data-testid="ms-play-ideas"
                            onClick={openPlayIdeas}
                            className="min-h-11 w-full flex items-center gap-2.5 rounded-xl p-3 text-start transition"
                            style={{ background: "var(--arbor-paper)", border: "1px solid var(--arbor-rule)" }}
                          >
                            <Icon name="sports_esports" size={18} style={{ color: "var(--arbor-ink-soft)" }} />
                            <span className="flex-1 t-base font-semibold" style={{ color: "var(--arbor-ink)" }}>
                              {t("ms.playIdeas", { area: shelfLabel(shelf, t) })}
                            </span>
                          </button>
                          <button
                            type="button"
                            data-testid="ms-map-ask-arbor"
                            onClick={() => askAboutShelf(shelf)}
                            className="min-h-11 inline-flex items-center gap-1.5 t-sm font-semibold"
                            style={{ color: "var(--arbor-ink)" }}
                          >
                            <Icon name="forum" size={16} />
                            {t("ms.askArbor")}
                          </button>
                          {(() => {
                            // P5 critic r2 (P0-1 / P0-2): ONE source line per shelf, in the page language, 44 px tall.
                            const domain = shelfItems[shelf].find((m) => !m.custom)?.domain;
                            const ref = domain ? DOMAIN_REFERENCES[domain] : undefined;
                            if (!domain || !ref) return null;
                            return (
                              <a
                                data-testid="ms-shelf-source"
                                href={ref.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex min-h-11 items-center gap-1.5 t-sm"
                                style={{ color: "var(--arbor-muted)" }}
                              >
                                <Icon name="menu_book" size={16} />
                                <span>{t("elev.loop.shelf.source", { label: t(DOMAIN_REFERENCE_LABEL_KEY(domain)) })}</span>
                              </a>
                            );
                          })()}
                        </div>
                      )}
                    </section>
                  );
                })}
                {/* Framer ruling 2: a shelf with no catalogue row (Sleep, Family)
                    never says "No milestones": it shows its shelf-level practice
                    as one thing to try, and no door; with none for this age the
                    shelves fold into ONE quiet line. */}
                {/* The shelves with no catalogue row (Sleep, Family) keep their one
                    thing to try under every area: the boards have no other home for it. */}
                {quietShelves.length > 0 && (
                  <div data-testid="ms-quiet-shelves" className="space-y-2 pt-3" style={{ borderTop: "1px solid var(--arbor-rule)" }}>
                    {quietShelves.filter((q) => q.practice).map((q) => (
                      <div key={q.shelf} id={`ms-at-${q.shelf}`} tabIndex={-1} data-testid="ms-shelf-try" data-shelf={q.shelf} className="flex scroll-mt-24 items-center gap-3 focus:outline-none">
                        <ShelfGlyph shelf={q.shelf} />
                        <p className="min-w-0 flex-1 t-sm leading-snug" style={{ color: "var(--arbor-ink-soft)" }}>
                          <span className="font-semibold" style={{ color: "var(--arbor-ink)" }}>{shelfLabel(q.shelf, t)}</span>
                          {" · "}{t("elev.loop.ms.tryLabel")}: {q.practice ? practiceText(q.practice, "do", uiLang === "he" ? "he" : "en", childProfile.gender) : ""}
                        </p>
                      </div>
                    ))}
                    {quietShelves.some((q) => !q.practice) && (
                      <p id="ms-at-quiet" tabIndex={-1} data-testid="ms-shelf-none" className="scroll-mt-24 t-sm focus:outline-none" style={{ color: "var(--arbor-muted)" }}>
                        {t("elev.loop.ms.quietNone", { shelves: quietShelves.filter((q) => !q.practice).map((q) => shelfLabel(q.shelf, t)).join(" · ") })}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
            <p data-testid="ms-footer" className="mt-3 t-sm" style={{ color: "var(--arbor-muted)" }}>{t("elev.loop.ms.footer")}</p>
            {corrected.applied && (
              <p data-testid="ms-corrected-note" className="mt-1 t-sm" style={{ color: "var(--arbor-muted)" }}>
                {t("ms.watch.corrected", { name: firstName || t("ms.watch.childFallback"), corrected: Math.round(corrected.correctedMonths), chrono: corrected.chronologicalMonths })}
              </p>
            )}
          </div>
  );
  const latestShelf = latestNoticed ? shelfOfMilestone(latestNoticed.milestone) : null;
  const latestShelfName = latestShelf ? shelfLabel(latestShelf, t) : latestNoticed ? domainLabel(latestNoticed.milestone.domain) : "";
  /* B-DESIGN-03 — "Not right? Change" rides at the END of the muted line
     (critic P2-12). It stays a 44 px target; the negative block margin keeps
     the line box at the text's own height. */
  const changeButton = (
    <button
      type="button"
      data-testid="ms-latest-change"
      onClick={() => setChangingLatest(true)}
      className="-my-3 inline-flex min-h-11 items-center align-middle t-sm font-semibold"
      style={{ color: "var(--arbor-clay)" }}
    >
      {t("elev.loop.latest.change")}
    </button>
  );
  /* B-DESIGN-03 (critic c2.r3 P2-12 + the stronger target): ONE muted t-sm
     line — the latest milestone, its shelf and its day as plain text (the
     green date chip is gone: the family's words are the one warm accent),
     the shared count, and Change at its end. Nothing at zero. */
  const latestLine = latestNoticed || recordCounts.noticed > 0 ? (
    <p data-testid="ms-latest" className="mt-2 min-w-0 t-sm leading-snug" style={{ color: "var(--arbor-muted)" }}>
      {latestNoticed && (
        <>
          {t("elev.ms.latest.lead", { name: firstName || t("ms.watch.childFallback") })}{" "}
          <bdi dir="auto" style={{ color: "var(--arbor-ink-soft)" }}>{milestoneText(latestNoticed.milestone, "title", t, msGender)}</bdi>
        </>
      )}
      {/* P7-DESIGN fix r1 (milestones design P2-a): no stranded "·" — below sm
          the clause after the title starts its own line WITHOUT a separator
          (the figcaption's way); from sm it runs on, after a " · ". */}
      <span data-testid="ms-latest-tail" className={latestNoticed ? "block sm:inline" : undefined}>
        {latestNoticed && (
          <>
            <span data-testid="ms-latest-area"><span className="hidden sm:inline"> · </span>{t("elev.ms.latest.area", { area: latestShelfName })} · </span>
            <span className="hidden sm:inline">{t("elev.ms.latest.when")} </span>
            <time data-testid="ms-latest-date" dateTime={latestNoticed.at} className="whitespace-nowrap">
              <bdi>{fmtDayV10(latestNoticed.at, uiLang)}</bdi>
            </time>
          </>
        )}
        {recordCounts.noticed > 0 && (
          <span data-testid="ms-map-count" className="arbor-num whitespace-nowrap">{latestNoticed ? " · " : ""}{recordCounts.noticed} {t("ms.domainOf")}</span>
        )}
        {latestNoticed && !changingLatest && (
          <>
            {" · "}
            {changeButton}
          </>
        )}
      </span>
    </p>
  ) : null;

  // The band names the child as the map's does ("Dylan's growth, in your words.").
  const [bandBefore, bandAfter = ""] = t("companion.milestones.title").split("{name}");
  const bandTitle = <>{bandBefore}<bdi dir="auto">{firstName || t("ms.watch.childFallback")}</bdi>{bandAfter || null}</>;
  const sinceAt = firstMilestoneRecord(milestones);
  const recordSinceDay = sinceAt === null ? null : fmtDayV10(sinceAt, uiLang);
  const stops = [
    { id: "ms-list", title: desk ? v10.listGuideList : v10.listShort, sub: v10.listGuideListSub },
    { id: "ms-tools", title: desk ? v10.listGuideTools : v10.toolsShort, sub: v10.listGuideToolsSub },
    { id: "ms-check", title: desk ? v10.listGuideCheck : v10.checkShort, sub: v10.listGuideCheckSub },
  ];
  // v10.1: the latest line (with Not right? Change), Born early and Add milestone — the list's tools.
  // The ONE warm accent (the newest kept words, or the first-open sentence).
  // v10.1: on a desk it leads the list's rail, so the first Seen it stays above the fold.
  /* The ONE warm accent: the family's newest kept words (last 7 days),
        editorial face on the 2 px ink rule; the shelf and the day on their
        own t-sm line beneath (P2-13, no stranded separator). No count, no
        date pressure. */
  const headerWords = headerQuote ? (
      <figure data-testid="ms-header-quote" className="arbor-accent-rule mt-3 min-w-0">
        <blockquote dir="auto" className="arbor-type-say" style={{ color: "var(--arbor-ink)" }}>
          {quoted(headerQuote.text)}
        </blockquote>
        <figcaption className="mt-1 t-sm leading-snug" style={{ color: "var(--arbor-muted)" }}>
          <bdi>{shelfLabel(headerQuote.shelf, t)}</bdi> · <bdi>{shelfDayLabel(headerQuote.at, noticeNow, uiLang === "he" ? "he" : "en")}</bdi>
        </figcaption>
      </figure>
    ) : !latestNoticed ? (
      <>
        {/* P5-LOOP c2 r1 (B-LOOP-NEW-1f) → c2 r2 (B-LOOP-NEW-2e): first
            open is ONE editorial sentence — it names the child and the
            first card, with no second instruction; no number, no chip. */}
        <p data-testid="ms-first-line" dir="auto" className="mt-3 leading-snug" style={{ fontFamily: "var(--font-editorial)", fontSize: "var(--t-lg)", color: "var(--arbor-ink)" }}>
          {firstCard
            ? t("elev.loop.ms.firstCard", { name: firstName || t("ms.watch.childFallback"), title: quoted(milestoneText(firstCard, "title", t, msGender)) })
            : t("elev.loop.ms.firstLine", { name: firstName || t("ms.watch.childFallback") })}
        </p>
        {!firstCard && (
          <p data-testid="ms-lede" className="t-sm mt-1 max-w-2xl" style={{ color: "var(--arbor-muted)" }}>
            {t("elev.loop.ms.lede")}
          </p>
        )}
      </>
    ) : null;
  const tools = (
    <div className="ms-list-tools">
      {(latestLine || (latestNoticed && changingLatest)) && (
        <div className="obj ms-latest">
          {latestNoticed && (
            <p className="ms-latest-h" data-testid="ms-latest-title">
              <span className="ogi" aria-hidden="true"><Icon name="star" size={18} /></span>
              <span>{v10.latestTitle.replace("{name}", firstName || t("ms.watch.childFallback"))}</span>
            </p>
          )}
          {latestLine}
          {/* Critic r3 (P1): correctable where it is read — "Not right?
              Change" opens the ONE answer group for the latest milestone. */}
          {latestNoticed && changingLatest ? (
            <div data-testid="ms-latest-change-answers">
              <SegmentedAnswers
                onAnswer={(status) => { observeMilestone(latestNoticed.milestone, status); setChangingLatest(false); }}
                ariaLabel={t("ms.observePrompt")}
                className="mt-2"
              />
            </div>
          ) : null}
        </div>
      )}
      {/* P5 critic r1 (P1-1): Born early sits AFTER the shelf map at every
          width (the contract's disclosure), never ahead of the one move. */}
            <BornEarlyFrame inline={comparisonMonths < 24 || !!gestationalWeeks} summary={t("ms.bornEarly")}>
              <div className="flex flex-col gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="p-1.5 rounded-lg flex items-center justify-center mt-0.5" style={{ background: "var(--arbor-green-soft)", color: "var(--arbor-green-ink)" }}><Icon name="child_care" size={16} /></span>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold" style={{ color: "var(--arbor-ink)" }}>{t("ms.bornEarly")}</span>
                      {corrected.applied && (
                        <span className="text-[12px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ color: "var(--arbor-green-ink)", background: "var(--arbor-green-soft)" }}>
                          {t("ms.correctedBadge")} · {corrected.correctedMonths}m
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] leading-relaxed" style={{ color: "var(--arbor-muted)" }}>{t("ms.gestationHint")}</p>
                  </div>
                </div>
                {!showGestation && (
                  <button
                    type="button"
                    onClick={() => { setGestationDraft(gestationalWeeks ? String(gestationalWeeks) : ""); setShowGestation(true); }}
                    className="text-xs font-bold px-3 py-2 min-h-11 rounded-xl transition self-start whitespace-nowrap"
                    style={{ color: "var(--arbor-green-ink)", background: "var(--arbor-green-soft)", border: "1px solid var(--arbor-rule-strong)" }}
                  >
                    {gestationalWeeks ? `${gestationalWeeks}w · ${t("ms.gestationSave")}` : t("ms.gestationLabel")}
                  </button>
                )}
              </div>
              {showGestation && (
                <form
                  onSubmit={(e) => { e.preventDefault(); const n = Number(gestationDraft); saveGestation(Number.isFinite(n) && n > 0 ? n : null); }}
                  className="flex flex-col gap-2 items-stretch mt-3"
                >
                  <label className="flex-1 flex items-center gap-2 text-[12px] font-bold" style={{ color: "var(--arbor-muted)" }}>
                    {t("ms.gestationLabel")}
                    <input
                      autoFocus
                      type="number"
                      min={22}
                      max={42}
                      inputMode="numeric"
                      value={gestationDraft}
                      onChange={(e) => setGestationDraft(e.target.value)}
                      placeholder="40"
                      className="w-24 min-h-11 rounded-xl px-3 py-2 text-sm focus:outline-none"
                      style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}
                    />
                  </label>
                  <div className="flex flex-wrap items-stretch gap-2">
                    <button type="submit" disabled={savingGestation} className="min-h-11 font-extrabold text-xs px-4 py-2 rounded-xl transition disabled:opacity-60" style={{ background: "var(--arbor-clay)", color: "var(--arbor-on-accent)" }}>
                      {savingGestation ? <Icon name="progress_activity" size={14} className="animate-spin" /> : t("ms.gestationSave")}
                    </button>
                    <button type="button" disabled={savingGestation} onClick={() => saveGestation(null)} className="min-h-11 text-xs px-3 py-2 rounded-xl" style={{ color: "var(--arbor-muted)", border: "1px solid var(--arbor-rule)" }}>{t("ms.gestationClear")}</button>
                    <button type="button" onClick={() => setShowGestation(false)} className="min-h-11 text-xs px-2" style={{ color: "var(--arbor-muted)" }}>{t("ms.cancel")}</button>
                  </div>
                </form>
              )}
            </BornEarlyFrame>

      {/* Add custom milestone */}
      <div data-module="milestones-custom" className={`${cardCls} p-5`}>
        {!showAdd ? (
          <div className="ms-add-row">
            <span className="ms-add-text"><b>{v10.notOnList}</b><span>{v10.notOnListSub}</span></span>
            <button onClick={() => setShowAdd(true)} className="btn sm min-h-11 ms-add-go">
              {t("ms.addMilestone")}
            </button>
          </div>
        ) : (
          <form onSubmit={submitCustom} className="flex flex-col sm:flex-row gap-2 items-stretch">
            <input autoFocus value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder={t("ms.newPlaceholder")} className="flex-1 rounded-xl px-3 py-2 text-sm focus:outline-none" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }} />
            <select value={newDomain} onChange={(e) => setNewDomain(e.target.value as DevelopmentalDomainId)} className="rounded-xl px-3 py-2 text-xs" style={{ background: "var(--arbor-paper-deep)", border: "1px solid var(--arbor-rule-strong)", color: "var(--arbor-ink)" }}>
              {domainOptions.map((d) => <option key={d.id} value={d.id}>{domainLabel(d.id)}</option>)}
            </select>
            <button type="submit" className="text-white font-extrabold text-xs px-4 py-2 min-h-11 rounded-xl transition" style={{ background: "var(--arbor-clay)" }}>{t("ms.add")}</button>
            <button type="button" onClick={() => setShowAdd(false)} className="touch-target px-2 text-xs" style={{ color: "var(--arbor-muted)" }}>{t("ms.cancel")}</button>
          </form>
        )}
      </div>

    </div>
  );

  return (
    <DsRoot composition={composition} className="ms-v10 ms-list" dir={uiLang === "he" ? "rtl" : "ltr"}>
      <Guide stops={stops} label={v10.onThisPage} mini={!desk} />
      <Route composition={composition}>
        <RouteSection id="ms-list" n={1} on aria-labelledby="ms-list-title">
          {/* v10.1: the band shared with the map (header, figure, Map / List). The
              list's own jump rail is its index of areas, so the band carries no
              second one and the first Seen it stays above the fold on a desk. */}
          <MilestonesBand composition={composition} kicker={v10.kicker} title={desk ? bandTitle : t("ms.title")} titleId="ms-list-title"
            current="list" totals={{ ...seenTotals(milestones), since: recordSinceDay }} compact>
            {/* The fold law: the list's first answer stays above the Ask bar, so
                the band is the compact one and the tiles carry the hint on a desk only. */}
            <DevelopmentMap milestones={milestones} observations={observations} openDomain={listArea === "all" ? null : listArea}
              onToggle={(area) => pickArea(area)} composition={composition} caption={desk ? "hint" : "none"}
              lead={desk ? undefined : (
                <span className="msl-lead-tools">
                  <button type="button" className="msl-icon min-h-11" data-testid="ms-search-open" aria-label={t("elev.loop.ms.search")} aria-expanded={searchOpen || !!query} onClick={() => setSearchOpen((v) => !v)}>
                    <Icon name="search" size={22} />
                  </button>
                  <button type="button" className={`chip msl-all min-h-11${listArea === "all" ? " on" : ""}`} data-testid="ms-area-all" aria-pressed={listArea === "all"} onClick={() => pickArea(listArea === "all" ? firstArea : "all")}>
                    {v10.allAreas} <b className="arbor-num">{allCount}</b>
                  </button>
                </span>
              )} />
          </MilestonesBand>
          <div className="ms-row">
            <div className="stg">
              <div className="mcst ms-list-stage">
      <div data-testid="ms-header" className="min-w-0">

                </div>

      {/* W5 mount — the R3 threshold-crossing pride moment. Designed for Today,
                    but Rule A caps Today's module budget, so it lives here: the Map is
                    where crossings are born. Renders nothing when there is no new
                    crossing; ≤1/session via the shared CelebrationMoment guard. */}
                <PrideMomentCard />
          
                {/* Master/detail spine: left rail = the persistent Development Map summary
                    (firewall-safe COUNT headline — never a 0–100 gauge or trend delta);
                    right pane = the seven-domain master list, or a single-domain drill-in. */}
                {/* Item 11 (IA-02): the surface contract reaches the DOM. `data-module`
                    marks a top-level sibling module (what moduleBudget counts);
                    `data-primary-move` marks the ONE control that performs the move
                    surfaceContract.ts declares for this route. */}
                {/* P5-LOOP c2 r1 (milestones P1 ×2): the Split renders only when its
                    rail has content (the under-2 lead); otherwise the map is ONE
                    start-aligned column with the header and the cards below it (the
                    root narrows to 760 px). The spine is a real box, so the root's gap
                    lands between it and Born early (it was a display:contents wrapper —
                    the space-y margin was dropped and the two touched at 0 px). */}
                <div data-module="milestones-spine" className="min-w-0">
                {shelfMap}
                </div>
              </div>
            </div>
            <div className="rlc" id="ms-tools">
              <MilestonesReadGuide steps="list" suggests={false} />
              {headerWords && <div className="obj ms-words-lead" data-testid="ms-words-lead">{headerWords}</div>}
              {tools}
            </div>
          </div>
        </RouteSection>
        <RouteSection id="ms-check" n={3} aria-labelledby="ms-check-title">
          <RouteHead id="ms-check-title" title={v10.checkSection} />
          {/* The Development check is its own page (#/screening); this is its one door
              from the list, introduced in Screening's own words (its band, its item
              count, its basis and trust lines). */}
          <div className="ms-check-link" data-testid="ms-check-link">
            <p className="ms-check-for"><span className="ogi" aria-hidden="true"><Icon name="fact_check" size={18} /></span>
              <span>{t("screen.introTitle", { name: firstName || t("ms.watch.childFallback"), band: t(`screen.band.${checkBand.id}`) })}</span></p>
            <p className="ms-check-body">{t("screen.intro.body", { n: checkBand.items.length })}</p>
            <p className="ms-check-chips"><span className="chip">{t("kit.trust.calm")}</span><span className="chip">{t("kit.trust.escalation")}</span></p>
            <div className="ms-check-go-row">
              <button type="button" className="btn primary min-h-11" data-testid="ms-check-start" onClick={() => setActiveTab("screening")}>
                <Icon name="fact_check" size={18} />
                {t("screen.start")}
              </button>
              <span className="ms-check-state" data-testid="ms-check-state">{lastCheckAt ? t("companion.milestones.checkLast", { date: fmtDayV10(lastCheckAt, uiLang) }) : t("companion.milestones.checkNever")}</span>
            </div>
            <p className="ms-check-basis">{t("screen.intro.basis")} {t("screen.trustNote")}</p>
          </div>
        </RouteSection>
      </Route>

      {/* GP-31 — the keepsake editor. One sheet for the whole list; a null
          milestone keeps it closed. Save/remove write through the pure
          helpers in lib/firstsKeepsake and persist to this child's own
          sweepable store — the milestone record itself is never touched. */}
      <FirstKeepsakeSheet
        key={`${keptNotes.scope}:${keepsakeFor ?? "closed"}`}
        open={Boolean(openKeepsake)}
        milestoneId={openKeepsake?.id ?? ""}
        milestoneTitle={openKeepsake ? milestoneText(openKeepsake, "title", t, msGender) : ""}
        childId={childProfile.id}
        childName={firstName}
        birthDate={childProfile.birthDate}
        keepsake={openKeepsake ? keepsakes[openKeepsake.id] ?? null : null}
        canShare={Boolean(openKeepsake && keptNotes.rows.has(openKeepsake.id)) && !keptNotes.disabled}
        beforeShare={keptNotes.beforeExport}
        onSave={saveKeepsake}
        onRemove={() => (openKeepsake ? dropKeepsake(openKeepsake.id) : Promise.resolve())}
        onSaved={keepsakeSaved}
        onClose={() => setKeepsakeFor(null)}
      />
    </DsRoot>
  );
}
