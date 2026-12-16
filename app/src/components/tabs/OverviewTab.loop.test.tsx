import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

/* B-LOOP-07 — Today = three blocks: Today's practice · Notice today ·
   Tonight, everything else behind ONE door. Source pins on OverviewTab (the
   leaf the framework check reads), the then/now words of the critic r3 G2
   ("it remembered what I wrote" shows a CHANGE in the parent's own words),
   and the firewall over every Today string. */

const state = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return {
    useLanguage: () => ({
      t: (k: string, v?: Record<string, string | number>) => translate(state.lang, k, v),
      uiLang: state.lang,
    }),
  };
});

import PracticeCard from "../loop/PracticeCard";
import { PRACTICES } from "../../content/practices";
import { ALL_MILESTONES } from "../../lib/milestoneData";
import { en, he } from "../../lib/i18n";
import { loopFirewallHits } from "../../lib/loop/firewall";
import { shelfWordsThenNow, THEN_GAP_DAYS } from "../../lib/today/shelfWords";
import { contractFor } from "../../lib/surfaceContract";
import { planToday } from "../overview/todayModules";
import { selectNowLead } from "../../lib/today/dayCard";
import type { BehaviorLog } from "../../types";
import type { ActionLoopEntry } from "../../actionLoop/model";
import { lastNightWords } from "../../lib/today/shelfWords";
import { tonightLineEntry, tonightOutcomeEntry } from "../../lib/loop/tonight";
import { practiceDoseEntry } from "../../lib/practice/choosePractice";
import { translate as translateFor } from "../../lib/i18n";

import { todayFile, todayLiveSource } from "../../testTodaySource";

const here = path.dirname(fileURLToPath(import.meta.url));
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "");
const OV = strip(todayLiveSource().replace(/\r\n/g, "\n"));

describe("OverviewTab — three blocks and one door (source pins)", () => {
  it("chooseTodayAction is retired; the record question is a single selected lead, never the old step chain", () => {
    expect(OV).not.toMatch(/chooseTodayAction/);
    for (const tok of ["<TodayRecommendation", "<PromptCaptureCard", "<TonightCard", "<TodayStarterCard", "<WeekAnchorCard", "<WeekOpenAnchorCard", "<DailyPlayCard"]) {
      expect(OV, tok).not.toContain(tok);
    }
    expect(OV.match(/<FromRecordCard\b/g)).toHaveLength(1);
    // B-TODAY-38: the urgent-setup lead heads the one chain; the record lead is its unchanged next branch.
    expect(OV).toContain('{lead === "urgent" ? <section');
    expect(OV).toContain(': lead === "record" ? <section');
    // B-DATA-14: the receipt also says when the answer is kept on this phone.
    expect(OV).toContain('record.receipt ? <FromRecordReceipt queued={record.queued} /> : record.opener && <FromRecordCard');
    expect(OV).toContain('stampMove="choose-next-step" disabled={record.saving} onAnswer={answer => void record.answer(answer)}');
  });

  // P5 design r1 P0-1 re-pin: the ONE stamp literal sits on the first
  // block's ANSWER group (PracticeCard / TonightFlow stampMove, the slot
  // NoticeCard answersAttrs), never on a wrapper around the whole card.
  it("one coordinator selects the lead from planToday, explicit Tonight and pending answers; stamps stay on real answers", () => {
    // The loop planner still decides evening eligibility; the coordinator protects in-flight answers.
    expect(OV).toContain("const selectedLead = selectNowLead({");
    expect(OV).toContain("chosen: !!chosen,");
    expect(OV).toContain("const currentSaveError = saveError && retryAction?.scope === scopeLease;");
    expect(OV).toContain("chosenPending: saving || currentSaveError,");
    expect(OV).toContain("manualTonight: tonightOpen,");
    expect(OV).toContain('tonight: loop.plan.order[0] === "tonight",');
    expect(OV).toContain("recordPending: record.saving || record.error,");
    expect(OV).toContain("onOpen={() => { loop.setTonightEarly(true); setTonightOpen(true); }}");
    // B-DESIGN-05 R1: the rows Waiting for you asks are blockNotices less the one the day card holds.
    expect(OV).toContain("const noticeRows = waitingNoticeRows(loop.blockNotices, dayCardNoticeId({");
    expect(OV).toContain('const showNotice = lead !== "notice" && loop.plan.order.includes("notice") && noticeRows.length > 0;');
    expect(strip(todayFile("NowView.tsx")).match(/data-primary-move/g)?.length).toBe(1);
    expect(strip(todayFile("NowLoopBlocks.tsx")).match(/data-primary-move/g)?.length).toBe(1);
    expect(OV).toContain('const stamp = { "data-primary-move": MOVE } as const;');
    expect(OV.match(/stampMove=\{MOVE\}/g)).toHaveLength(2);
    expect(OV).not.toMatch(/<div data-primary-move=/);
    expect(contractFor("overview")).toMatchObject({ primaryMove: "choose-next-step", moduleBudget: 3, demotionTarget: "disclosure" });
  });

  it("an explicit Tonight choice leads unless an answer is saving or awaiting retry", () => {
    const base = { chosen: false, record: false, recordPending: false, tonight: false, visit: null, fallback: "practice" as const };
    const visit = { id: "visit", when: "", who: "", role: "Speech therapist", mode: "In person" as const };
    expect(selectNowLead({ ...base, tonight: true })).toBe("tonight");
    expect(selectNowLead({ ...base, chosen: true, tonight: true })).toBe("step");
    expect(selectNowLead({ ...base, visit, tonight: true, record: true })).toBe("visit");
    for (const chosen of [false, true]) {
      expect(selectNowLead({ ...base, chosen, visit, manualTonight: true })).toBe("tonight");
    }
    expect(selectNowLead({ ...base, chosen: true, chosenPending: true, manualTonight: true })).toBe("step");
    expect(selectNowLead({ ...base, record: true, recordPending: true, visit, tonight: true, manualTonight: true })).toBe("record");
  });

  // v4 re-pin (blueprint decision 5): "More for today" dissolved — no
  // collapsed door; each of its lines lives in the object it belongs to
  // (NowTodayLines): What changed in the week card, the say-back and the
  // clinical watch signal in Notice today, the ONE proactive slot, the sibling
  // lines and the evening story in the agenda. Daily Play left for Together.
  it("Tonight is a pointer line in the morning, the flow in the evening; the door's lines live in their objects", () => {
    // v10.1: the pointer is a Coming up row (NowRow) carrying the same test id.
    expect(OV).toContain('testId="today-tonight-pointer"');
    expect(OV).toContain("<TonightFlow");
    expect(OV).not.toContain('data-testid="today-door"');
    expect(OV).not.toMatch(/<details className="now-more"/);
    for (const tok of ["<WhatChanged", "today-agenda-story", "<TodaySayBackLine", "<ArborNoticedCard", "<CompanionOfferSlot", "<FamilyOfferLines"]) {
      expect(OV, tok).toContain(tok);
    }
    expect(OV).not.toContain("today-door-play");
    for (const tok of ["<LifecycleMomentCard", "<FirstStepsRail", "<TodayActionLoop", "<TodayStepLine"]) expect(OV, tok).not.toContain(tok);
    expect(OV).toContain("changed.lines.slice(0, 3)");
  });

  it("the practice is the B-LOOP-09 chooser with the AI pick only inside its candidates; Notice never shows the practice's shelf", () => {
    expect(OV).toContain("choosePractice({");
    expect(OV).toContain("aiPracticeId,");
    expect(OV).toContain("excludeShelves: pick ? [pick.shelf] : [],");
    expect(OV).toContain("(pick ? noticeCards : noticeCards.slice(1)).slice(0, 2)");
  });

  it("the parent's own words on the practice's shelf, THEN and NOW, sit in the practice card", () => {
    expect(OV).toContain("shelfWordsThenNow(observations, behaviorLogs, pick.shelf)");
    expect(OV).toContain("[words.then, words.now]");
    expect(OV).toContain("quotes={loop.quotes}");
  });
});

describe("shelfWordsThenNow — a change in the parent's own words", () => {
  const log = (id: string, trigger: string, daysAgo: number) =>
    ({ id, timestamp: new Date(Date.UTC(2026, 9, 6) - daysAgo * 86_400_000).toISOString(), behaviorType: "Moment", durationMinutes: 0, trigger }) as BehaviorLog;
  const obs = (l: BehaviorLog, shelf: string) => ({ id: `behaviorLogs:${l.id}`, origin: "behaviorLogs" as const, shelf: shelf as never, at: l.timestamp });
  const older = log("a", "Bath ended in tears again tonight", 40);
  const mid = log("b", "Bath was a little easier, he poured the water", 3);
  const newest = log("c", "Sang the whole bath song on his own", 1);
  const other = log("d", "Played with blocks for a long time today", 0);

  it("now = the newest note on the shelf; then = the newest note ≥ 7 days before it; other shelves never mix in", () => {
    const r = shelfWordsThenNow([obs(older, "sleep"), obs(mid, "sleep"), obs(newest, "sleep"), obs(other, "play")], [older, mid, newest, other], "sleep");
    expect(r.now?.text).toBe("Sang the whole bath song on his own");
    expect(r.then?.text).toBe("Bath ended in tears again tonight");
    expect(THEN_GAP_DAYS).toBe(7);
  });
  it("one note → now only; none → nothing (no generic line)", () => {
    expect(shelfWordsThenNow([obs(newest, "sleep")], [newest], "sleep")).toEqual({ now: { text: newest.trigger, at: newest.timestamp }, then: null });
    expect(shelfWordsThenNow([], [], "sleep")).toEqual({ now: null, then: null });
  });
  it("the card quotes both lines with their dates, verbatim, no verdict between them", () => {
    state.lang = "en";
    const p = PRACTICES.find((x) => x.milestoneId)!;
    const m = ALL_MILESTONES.find((x) => x.id === p.milestoneId)!;
    const html = renderToStaticMarkup(
      <PracticeCard practice={p} milestone={m} shelf={p.shelf} childName="Dylan" answered={null} onAnswer={() => undefined}
        quotes={[{ text: "Bath ended in tears again tonight", date: "27 Aug" }, { text: "Sang the whole bath song on his own", date: "5 Oct" }]} />,
    );
    expect(html.match(/data-testid="practice-quote"/g)).toHaveLength(2);
    expect(html.indexOf("Bath ended in tears")).toBeLessThan(html.indexOf("Sang the whole bath song"));
    expect(html).not.toMatch(/better|improv|progress|worse/i);
  });
});

describe("P5-LOOP c2 r1 — the words slot is fed by the loop (last night's line), then the shelf, then nothing", () => {
  const NOW = new Date(2026, 9, 7, 7, 30);
  const yesterday = new Date(2026, 9, 6, 9);
  const row = (at: Date, extra: Partial<ActionLoopEntry> = {}): ActionLoopEntry => ({
    ...practiceDoseEntry({ practice: PRACTICES.find((p) => p.shelf === "feelings")!, milestone: null, shelf: "feelings" }, "did", "kid-1", "x", at),
    ...extra,
  });

  it("lastNightWords: yesterday's dose row with its 'What happened?' line, quoted with its shelf; nothing else counts", () => {
    const night = tonightLineEntry(tonightOutcomeEntry(row(yesterday), "helped", new Date(2026, 9, 6, 21)), "  he picked   the pyjamas himself ")!;
    expect(lastNightWords([night], "kid-1", NOW)).toEqual({ text: "he picked the pyjamas himself", at: night.outcomeAt, shelf: "feelings" });
    // no line → null; a line from two nights ago is not "last night"; another child's row never
    expect(lastNightWords([row(yesterday)], "kid-1", NOW)).toBeNull();
    expect(lastNightWords([tonightLineEntry(row(new Date(2026, 9, 5, 9)), "older")!], "kid-1", NOW)).toBeNull();
    expect(lastNightWords([night], "kid-2", NOW)).toBeNull();
    expect(tonightLineEntry(row(yesterday), "   ")).toBeNull();
  });

  it("OverviewTab feeds the slot from lastNightWords first, the shelf's THEN/NOW notes second, and writes the night line through tonightLineEntry", () => {
    expect(OV).toContain("lastNightWords(actionLoop, childProfile.id, now)");
    // c2 r2 (P1-1, B-LOOP-NEW-2a): last night's line is shelved AND dated
    expect(OV).toMatch(/const quotes: PracticeQuote\[\] = lastNight[\s\S]{0,120}\?\s*\[\{ text: lastNight\.text, lead: t\("elev\.loop\.practice\.lastNight"\), shelf: `\$\{shelfLabel\(lastNight\.shelf, t\)\} · \$\{dateOf\(lastNight\.at\)\}`, onShelf: !!pick && lastNight\.shelf === pick\.shelf \}\]\s*:\s*\[words\.then, words\.now\]/);
    expect(OV).toContain("tonightLineEntry(dose ?? practiceDoseEntry(pick, \"did\", childProfile.id, sayText), text)");
    expect(OV).not.toMatch(/whatHappened: line/);
    // the why answers the quotes; the chosen reason holds after the answer (P2-1)
    expect(OV).toContain('return "since";');
    expect(OV).toContain('return shelfNewestAt ? "empty" : "startsPage";');
    expect(OV).toContain("if (pick && !dose) frozenWhy.current = { id: pick.practice.id, reason: liveWhy };");
  });

  for (const lang of ["en", "he"] as const) {
    it(`${lang}: c2 r2 P1-2 — the tonight-mode card OFFERS the practice (caption, 'for tonight' say, do-line, stamped Did it), never 'Did you try it today?'`, () => {
      state.lang = lang;
      const p = PRACTICES.find((x) => x.shelf === "sleep")!;
      const html = renderToStaticMarkup(
        <PracticeCard practice={p} milestone={null} shelf="sleep" childName="Dylan" answered={null} onAnswer={() => undefined} stampMove="do-practice" mode="tonight" />,
      ).replace(/&#x27;/g, "'");
      expect(html).toContain('data-mode="tonight"');
      expect(html).toContain(translateFor(lang, "elev.loop.tonight.practice.caption"));
      expect(html).toContain(translateFor(lang, "elev.loop.practice.sayTonight"));
      expect(html).not.toContain(translateFor(lang, "elev.loop.tonight.practice.q"));
      expect(html.match(/data-primary-move="do-practice"/g)).toHaveLength(1);
      expect(html).toMatch(/data-testid="practice-answers"[^>]*data-primary-move="do-practice"|data-primary-move="do-practice"[^>]*data-testid="practice-answers"/);
      // the day card is unchanged
      const day = renderToStaticMarkup(<PracticeCard practice={p} milestone={null} shelf="sleep" childName="Dylan" answered={null} onAnswer={() => undefined} />).replace(/&#x27;/g, "'");
      expect(day).toContain('data-mode="day"');
      expect(day).toContain(translateFor(lang, "elev.loop.practice.caption"));
    });
  }

  for (const lang of ["en", "he"] as const) {
    it(`${lang}: line 1 is last night's words with its shelf; the quotes and the say share ONE --arbor-ink rule; the why answers the words`, () => {
      state.lang = lang;
      const p = PRACTICES.find((x) => x.shelf === "sleep")!;
      const lead = translateFor(lang, "elev.loop.practice.lastNight");
      const html = renderToStaticMarkup(
        <PracticeCard practice={p} milestone={null} shelf="sleep" childName="Dylan" answered={null} onAnswer={() => undefined}
          quotes={[{ text: "he picked the pyjamas himself", lead, shelf: lang === "he" ? "רגשות" : "Feelings" }]}
          whyReason="since" whyDate="29 Aug" />,
      );
      const words = html.match(/<div data-testid="practice-words"[^>]*>/)![0];
      // B-DESIGN-04: the ONE rule is .arbor-accent-rule (2 px --arbor-ink, index.css)
      expect(words).toMatch(/\barbor-accent-rule\b/);
      expect(html).not.toMatch(/data-testid="practice-say"[^>]*border-s-2/);
      expect(html).not.toMatch(/data-testid="practice-quotes"[^>]*border/);
      expect(html.indexOf(lead)).toBeLessThan(html.lastIndexOf("he picked the pyjamas himself"));
      expect(html).toMatch(/data-testid="practice-quote-shelf"[^>]*>[^<]*<bdi>(Feelings|רגשות)<\/bdi>/);
      expect(html.match(/data-testid="practice-quote"/g)).toHaveLength(1);
      expect(html).toContain("29 Aug");
      expect(html).not.toMatch(/better|improv|progress|worse|streak/i);
      // nothing on the shelf at all → "tonight's answer starts that page"
      const empty = renderToStaticMarkup(
        <PracticeCard practice={p} milestone={null} shelf="sleep" childName="Dylan" answered={null} onAnswer={() => undefined} whyReason="startsPage" />,
      );
      expect(empty).not.toContain('data-testid="practice-quotes"');
      expect(empty).toContain(translateFor(lang, "elev.loop.practice.whyStartsPage", { name: "Dylan", shelf: translateFor(lang, "elev.shelves.sleep") }).slice(0, 12));
      // "since" without a date never renders a dangling "from ;" — the plain line instead
      const noDate = renderToStaticMarkup(
        <PracticeCard practice={p} milestone={null} shelf="sleep" childName="Dylan" answered={null} onAnswer={() => undefined} whyReason="since" />,
      );
      expect(noDate).not.toMatch(/from ;|מ־;/);
    });
  }
});

describe("every Today / practice / tonight string — no streak, no count of days, no verdict (EN + HE)", () => {
  it("scan", () => {
    for (const dict of [en, he]) {
      for (const [k, v] of Object.entries(dict)) {
        if (!/^elev\.loop\.(today|practice|tonight|door)\./.test(k)) continue;
        expect(loopFirewallHits(v), k).toEqual([]);
        expect(v, k).not.toMatch(/ברצף|in a row|\bstreak/i);
      }
    }
  });
});

/* B-DESIGN-04 (P7-DESIGN, blend frame 01 — 8 Oct): Today takes the chosen
   direction. The practice card is the ONE primary card (the deep shadow lives
   in PracticeCard alone — PracticeCard.fold pins it); "Notice today" opens on
   the editorial section head (glyph · title · hairline) over ONE card on the
   hairline-ring depth; every Notice answer on the route is the ONE segmented
   control; the door keeps its content and loses the dashed border. */
describe("B-DESIGN-04 · Today takes the blend frame", () => {
  const TF = strip(readFileSync(path.join(here, "..", "loop", "TonightFlow.tsx"), "utf8").replace(/\r\n/g, "\n"));
  // v4 re-pin: Notice today is one object with a head — the gradient chip
  // (visibility), the h2 the section is labelled by with the open count, the
  // sub-line — and a 44 px fold toggle over its one card of rows.
  // v4 design re-pin (Arbor v4 · NOTICE TODAY): the head is ONE line and the
  // whole line is the fold control (a button inside the h2); the rows are the
  // compact NowNoticeRow (chip · title over shelf · inline answers), and a foot
  // closes the card: not a score, and the way to every milestone.
  // v10.1 re-pin (N-Now V77, Waiting for you › Now): ONE card. Its head — "Did you notice this today?" and the
  // place of the row being asked ("1 of 2") — is the 44 px fold control inside the h2 the section is labelled by;
  // the row being asked is drawn large with the worded tray; answered rows stay compact with Undo/Change; the foot
  // is the way to every milestone.
  it("Notice today = one card: the question head (the h2 id the section is labelled by, n of N, the fold toggle) over the asked row", () => {
    const blocks = strip(todayFile("NowLoopBlocks.tsx"));
    const block = blocks.slice(blocks.indexOf('data-testid="today-notice"'), blocks.indexOf("export function NowTonightLead"));
    expect(block).toContain('<h2 className="now-notice-heading">');
    expect(block).toContain('<span id={`${id}-notice`}>{q}</span>');
    expect(block).toContain('data-testid="today-notice-count">{NOW_V10_COPY[uiLang === "he" ? "he" : "en"].nOfTotal(position, rows.length)}');
    expect(block).toContain("aria-expanded={open}");
    expect(block).toContain("aria-labelledby={`${id}-notice`}");
    expect(block).toContain('<div className="nw-ask-body" id={`${id}-notice-body`} hidden={!open}>');
    expect(block).toContain("<NowNoticeRow key={c.milestone.id} index={i} ask={i === current}");
    expect(block).toContain('data-testid="today-notice-all" onClick={() => setActiveTab("development")}');
    // negative controls: the v4 chip head and its sub-line are gone, and the big Notice object never stands in the rows
    expect(block).not.toContain('<BrandChip icon="visibility"');
    expect(block).not.toContain("noticeSummaryKey(");
    expect(block).not.toContain("<NoticeCard");
    expect(block).not.toMatch(/rounded-\[|text-\[\d/);
  });
  it("every NoticeCard on Today (the slot card, the Notice rows, Tonight's step 3) answers segmented", () => {
    // v4 design re-pin: the slot card is the one NoticeCard left on Now (the
    // rows are NowNoticeRow's inline answers); Tonight's step 3 is unchanged.
    expect(OV.match(/<NoticeCard\b/g)).toHaveLength(1);
    expect(OV.match(/<NoticeCard\b[^>]*answers="segmented"/g)).toHaveLength(1);
    expect(OV.match(/<NowNoticeRow\b/g)).toHaveLength(1);
    expect(TF.match(/<NoticeCard\b/g)).toHaveLength(1);
    expect(TF).toMatch(/<NoticeCard\b[^>]*answers="segmented"/);
  });
  it("the deep shadow belongs to the day's ONE primary card — the morning practice card or, at 21:00, the Tonight card (R6; they never render together); the door is a solid hairline", () => {
    // Parity 9 Oct: the loop blocks add no depth of their own (PracticeCard and
    // TonightFlow carry it); each Now lead that is not a loop card carries it
    // itself — the visit, chosen step, program, recommendation — and exactly
    // one lead renders, so one deep card is on screen.
    expect(strip(todayFile("NowLoopBlocks.tsx"))).not.toMatch(/arbor-depth-primary|--arbor-shadow-primary/);
    const view = strip(todayFile("NowView.tsx"));
    // H04 (Now by the hour): the morning routine is a fourth deep lead card (the plan book at bedtime is a loop card).
    expect(view.match(/arbor-depth-primary/g)).toHaveLength(4);
    // These four deep cards are alternatives in the same lead expression.
    for (const [lead, guard] of [["routine", "routineNow"], ["visit", "visit"], ["step", "chosen"], ["program", "program"]]) {
      expect(view).toContain(`: lead === "${lead}" && ${guard} ? <section className="now-lead arbor-depth-primary" data-module="now-${lead}"`);
    }
    expect(view).toContain(': lead === "tonight" ? <section');
    expect(view).toContain(': lead === "practice" && loop.pick ? <section');
    expect(view).toContain(': <NowRecommendation name={name} onTalkOpen={talk} journal={loop.journal} />}');
    expect(strip(todayFile("NowRecommendation.tsx")).match(/arbor-depth-primary/g)).toHaveLength(1);
    // P7-DESIGN fix r1 (framer ruling R6, overview design P1-1): Tonight is the evening's primary card —
    // the morning card's depth on the token radius, the caption in the label style, "1 of 3" inside the
    // header row, the say at .arbor-type-say, no hard-coded text-[Npx]
    expect(TF.match(/arbor-depth-primary/g)).toHaveLength(1);
    expect(TF).toContain('data-testid="tonight-card" className="arbor-depth-primary p-4 sm:p-5" style={{ background: "var(--arbor-paper-elevated)", borderRadius: "var(--r-xl)" }}');
    expect(TF).toMatch(/data-testid="tonight-kicker" className="arbor-type-kicker"/);
    const band = TF.slice(TF.indexOf('data-testid="tonight-band"'), TF.indexOf("</header>"));
    expect(band).toContain("{progress(1)}");
    expect(TF).toContain('data-testid="tonight-say" className="mt-2 arbor-accent-rule arbor-type-say"');
    expect(TF).not.toMatch(/text-\[\d/);
    expect(TF).not.toMatch(/rounded-\[18px\]/);
    // the evening plan never mounts the practice card beside Tonight (one deep card on screen)
    for (const practiceShown of [true, false, undefined]) {
      const order = planToday({ evening: true, tonight: true, notice: true, practice: true, practiceShown } as Parameters<typeof planToday>[0]).order;
      expect(order.includes("practice") && order.includes("tonight"), String(practiceShown)).toBe(false);
    }
    const css = readFileSync(path.join(here, "..", "companion", "nowView.css"), "utf8");
    // v4: the door is gone; Notice today, the week card and the glance are solid hairlines, never dashed.
    expect(css).toMatch(/\.now-notice \{[^}]*box-shadow: 0 0 0 1px var\(--arbor-rule\)/);
    expect(css).toMatch(/\.now-week, \.now-glance \{[^}]*border: 1px solid var\(--arbor-rule\)/);
    expect(css.match(/\.now-(?:notice|week|glance)[^{]*\{[^}]*\}/g)?.join("\n")).not.toMatch(/dashed/);
  });
  it("the flat loop glyph is gone from Today: PracticeCard, NoticeCard and TonightFlow mount the duotone one", () => {
    for (const rel of ["PracticeCard.tsx", "NoticeCard.tsx", "TonightFlow.tsx"]) {
      const src = readFileSync(path.join(here, "..", "loop", rel), "utf8");
      expect(src, rel).toMatch(/import \{ ShelfGlyph \} from "\.\.\/ui\/ShelfGlyph";/);
      expect(src, rel).not.toMatch(/<ShelfGlyph\b[^>]*size=\{(?:36|40)\}/);
    }
  });
});
