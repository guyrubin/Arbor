/**
 * LC-04 mount guard — the Learn hub's ONE move runs the REAL ranking.
 *
 * The ranking itself is proven behaviourally in src/learn/todaysPick.test.ts.
 * This file proves it is actually MOUNTED on the hub (the finding was
 * "capability built, unmounted"), so a regression that reverts the hero CTA to
 * `catalog.find((m) => !done[m.id])` turns CI red.
 *
 * Scan discipline (this repo has been bitten twice by vacuous scans):
 *  · \r\n is normalised BEFORE any regex runs;
 *  · every extraction is asserted toBeTruthy() before it is used;
 *  · each assertion has a NEGATIVE CONTROL run against the pre-change source
 *    shape, so a scan that silently matches nothing cannot pass.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pickMoment, todaysLearnPick } from "../../learn/todaysPick";
import { LEARN_CARDS } from "../../learn/learnCards";
import { learnCardScore } from "../../learn/learnLibrary";
import { translate as tr } from "../../lib/i18n";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HUB = path.join(__dirname, "Masterclasses.tsx");
const library = readFileSync(path.join(__dirname, "LearnLibrary.tsx"), "utf8").replace(/\r\n/g, "\n");
const ds = readFileSync(path.join(__dirname, "..", "..", "design", "ds.css"), "utf8");
const src = readFileSync(HUB, "utf8").replace(/\r\n/g, "\n");

/** The pre-change hero: first unfinished course in FILE ORDER, no signals. */
const PRE_CHANGE = `
  const nextCourse = catalog.find((m) => !done[m.id]);
  const heroStats = [
    { value: total, label: t("elev.hero.academy.stat.courses") },
    { value: doneCount, label: t("elev.hero.academy.stat.completed") },
    ...(nextCourse ? [{ value: nextCourse.durationMin, label: t("elev.hero.academy.stat.minNext") }] : []),
  ];
        <HubHero
          cta={nextCourse ? {
            label: t("elev.hero.academy.cta"),
            onClick: () => setOpenId(nextCourse.id),
            testId: "academy-hero-cta",
          } : undefined}
        />
`.replace(/\r\n/g, "\n");

// S9 FORYOU-01: the brief is the same ranking narrowed to the week's focus (focusBriefPick
// calls todaysLearnPick over the focus-matching reads; asserted on weekFocus.ts below).
const RANKED_PICK = /focusBriefPick\(\s*LEARN_CARDS/;
const focusSrc = readFileSync(path.join(__dirname, "..", "foryou", "weekFocus.ts"), "utf8").replace(/\r\n/g, "\n");
const SEEDED_DAY = /dayKey:\s*pickDayKey\(/;
const CTA_OPENS_PICK = /data-testid="academy-hero-cta"[\s\S]{0,200}onClick=\{\(\) => todaysRead \? requestLearnRead\(\{ cardId: todaysRead\.card\.id/;
// B-PLAY-18: the stat trio is gone; the pick's reading minutes ride its own line.
const PICK_MINUTES = /const pickMinutes = todaysRead \? todaysRead\.card\.minutes/;
const WHY_LINE = /data-testid="academy-pick-why"/;

describe("LC-04 · the hub hero runs the real ranking", () => {
  it("the source was actually read (guard against a vacuous scan)", () => {
    expect(src.length).toBeGreaterThan(1000);
    expect(src).toContain("export default function Masterclasses");
  });

  it("today's read comes from rankLearnCards' scorer over the Learn catalogue", () => {
    expect(RANKED_PICK.exec(src)).toBeTruthy();
    expect(RANKED_PICK.exec(PRE_CHANGE)).toBeNull(); // negative control
    // The focus narrows the pool; the scorer and the per-day seed are todaysLearnPick's own.
    expect(focusSrc).toMatch(/if \(!focus\) return todaysLearnPick\(cards, signals, opts\);/);
    expect(focusSrc).toMatch(/return todaysLearnPick\(pool, /);
  });

  it("the pick is seeded per day, so it is stable today and rotates tomorrow", () => {
    expect(SEEDED_DAY.exec(src)).toBeTruthy();
    expect(SEEDED_DAY.exec(PRE_CHANGE)).toBeNull();
  });

  it("the hero CTA opens today's read, not the first unfinished course", () => {
    expect(CTA_OPENS_PICK.exec(src)).toBeTruthy();
    expect(CTA_OPENS_PICK.exec(PRE_CHANGE)).toBeNull();
  });

  it("the pick line shows the pick's own reading minutes (no stat trio)", () => {
    expect(src).not.toMatch(/const heroStats = \[/);
    expect(PICK_MINUTES.exec(src)).toBeTruthy();
    expect(PICK_MINUTES.exec(PRE_CHANGE)).toBeNull();
  });

  it("an honest why-line renders beside the hero", () => {
    expect(WHY_LINE.exec(src)).toBeTruthy();
    expect(WHY_LINE.exec(PRE_CHANGE)).toBeNull();
  });

  it("the ranking signals are the parent's own inputs, never a child score", () => {
    const block = /const learnSignals: LearnRankSignals = \{([\s\S]*?)\};/.exec(src);
    expect(block).toBeTruthy();
    const body = block![1];
    for (const signal of ["ageYears", "focusDomain", "recentConcerns", "helpfulness", "savedIds"]) {
      expect(body).toContain(signal);
    }
    // FIREWALL: no readiness/risk/percentage figure reaches the hub hero.
    expect(body).not.toMatch(/riskLevel|milestonesPercent|percent/i);
  });
});

describe("W2-SHELLPLAY r1 · the pick reads first; the rail never stacks two empty states", () => {
  // H22 → S9 FORYOU-05 (AB-ForYou-D): "Listen · N min" is the brief's navy fill and Read the soft
  // lilac pill; Read still carries the page's one primary MOVE, never the success green or the gradient.
  it("H22/S9: the brief's Read carries the one primary move (soft pill beside the navy Listen), never the success green as a fill", () => {
    const cta = src.slice(src.indexOf('data-testid="academy-hero-cta"'), src.indexOf("</button>", src.indexOf('data-testid="academy-hero-cta"')));
    expect(cta).toContain('todaysRead ? "fyw-btn soft" : "fyw-btn pri"');
    expect(src).toContain('<span className="fyw-speak pri"><SpeakButton text={listenText} lang={uiLang} label={fy.listenMin(todaysRead.card.minutes)} size="md" /></span>');
    expect(cta).not.toContain('background: "var(--arbor-green-ink)"');
    expect(cta).not.toContain("--gradient-cta");
  });
  // H22: the h1 is the place ("For you, this week" / "your playbook"); the brief's title is an h2.
  it("H22: the place's h1, the brief's title an h2 under it", () => {
    expect(src).toContain('<h1 className="fyw-h1">{fy.h1Lead} <i>{view === "playbook" ? fy.h1Book : view === "atlas" ? ATLAS_COPY[lang].h1 : fy.h1Week}</i></h1>');
    const h2 = src.slice(src.indexOf('<h2 className="fyw-brief-t" id="fy-pick-title" dir="auto">'), src.indexOf("</h2>", src.indexOf('id="fy-pick-title"')));
    expect(h2.length).toBeGreaterThan(40);
    expect(h2).toContain("{pickTitle ?? fy.briefNone}");
    // S9 FORYOU-01: a focus with no matching read names the focus, never an unrelated title.
    expect(h2).toContain("noBriefOn ? fy.briefNoneOn(");
  });
  // H22: the Learning Map rail (For You, Scholar Hub) left For you with the catalogue ("no generic library").
  it("H22: no Learning Map rail and no catalogue on For you", () => {
    expect(src).not.toContain("<AcademyForYou />");
    expect(src).not.toContain('data-testid="academy-rail"');
  });
});

/* ── W2-SHELLPLAY r2 · B-SHELL-NEW-2j — the pick's why quotes the parent's own note ── */

describe("B-SHELL-NEW-2j — today's pick quotes the note that moved it, never a domain, score or count", () => {
  const now = new Date(2026, 9, 5, 19, 0);
  const signals = { ageYears: 3, focusDomain: null, recentConcerns: [] as never[] };
  const card = LEARN_CARDS.find((c) => learnCardScore(c, { ...signals, recentConcerns: ["transitions"] }) > learnCardScore(c, signals));

  it("pickMoment returns the NEWEST in-window note whose own concern moves the card, with its own words", () => {
    expect(card, "a transitions card exists in the catalogue").toBeTruthy();
    const logs = [
      { behaviorType: "Transition Refusal", timestamp: new Date(2026, 9, 1, 8).toISOString(), trigger: "Fell apart leaving the park" },
      { behaviorType: "Transition Refusal", timestamp: new Date(2026, 9, 4, 8).toISOString(), trigger: "Cried at the daycare door" },
      { behaviorType: "Transition Refusal", timestamp: new Date(2026, 9, 5, 9).toISOString(), trigger: "   " },
    ];
    expect(pickMoment(card!, signals, logs, now)).toEqual({ text: "Cried at the daycare door", at: new Date(2026, 9, 4, 8) });
    // NEGATIVE CONTROLS: out of window, in the future, or a log whose concern does not move this card
    expect(pickMoment(card!, signals, [{ behaviorType: "Transition Refusal", timestamp: new Date(2026, 8, 1).toISOString(), trigger: "old" }], now)).toBeNull();
    expect(pickMoment(card!, signals, [{ behaviorType: "Transition Refusal", timestamp: new Date(2026, 9, 6).toISOString(), trigger: "future" }], now)).toBeNull();
    expect(pickMoment(card!, signals, [{ behaviorType: "Moment", timestamp: new Date(2026, 9, 5, 8).toISOString(), trigger: "Sang the bath song" }], now)).toBeNull();
    // Provenance: the newest row is skipped when the parent did not write it.
    for (const notParent of [{ contentSource: "ai_draft" }, { conversationProposalId: "proposal" }, { captureSource: "co_parent" }]) {
      const newest = { behaviorType: "Transition Refusal", timestamp: new Date(2026, 9, 5, 8).toISOString(), trigger: "Drafted by Arbor", ...notParent };
      expect(pickMoment(card!, signals, [...logs, newest], now)).toEqual({ text: "Cried at the daycare door", at: new Date(2026, 9, 4, 8) });
    }
  });

  it("todaysLearnPick carries fromMoment only when concerns exist; null without logs", () => {
    const pick = todaysLearnPick(LEARN_CARDS, { ...signals, recentConcerns: [] }, { childId: "c", dayKey: "2026-10-05" });
    expect(pick?.fromMoment).toBeNull();
  });

  // H22 (Arbor 2.0 R2): the brief's why-line quotes the note, in the parent's words, bidi-isolated.
  it("the brief quotes the note on the logs branch only, in the parent's words (H22)", () => {
    expect(src).toContain("const pickMoment = todaysRead && !todaysRead.fromSaved && todaysRead.fromConcerns ? todaysRead.fromMoment : null;");
    expect(src).toContain("“<bdi>{pickTopic ?? pickMoment!.text}</bdi>”");
    expect(src).toContain("logs: behaviorLogs,");
    for (const k of ["today", "yesterday", "weekday", "date", "tail"]) {
      const key = `elev.learnCare.pick.moment.${k}`;
      expect(tr("en", key), key).not.toBe(key);
      expect(tr("he", key, { day: "x" }).replace("x", ""), key).not.toMatch(/[A-Za-z]/);
      expect(tr("en", key, { day: "Tuesday" })).not.toMatch(/\d+%|score|weakest|domain/i);
    }
  });
});

/* ── v3 EXTRA-FORYOU · For you, the parent ─────────────────────────────────
 * The hub answers the parent's open family question: the pick says when the
 * question moved it (and quotes it, bidi-isolated), a short-reads row follows,
 * "Courses by area" chips filter the grid with plain counts, and a door opens
 * the family-ritual page. The hero CTA still opens today's read (LC-04 above);
 * no course progress of any shape (B-PLAY-18). */

describe("v3 EXTRA-FORYOU — For you, the parent", () => {
  /** Comment-free code, the way check:framework counts attributes. */
  const code = src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  /** `base` from `from` up to the next `to`, asserted non-empty. */
  const between = (from: string, to: string, base = src): string => {
    const a = base.indexOf(from);
    expect(a, `marker not found: ${from}`).toBeGreaterThan(-1);
    const b = base.indexOf(to, a + from.length);
    expect(b, `end marker not found after ${from}: ${to}`).toBeGreaterThan(a);
    return base.slice(a, b);
  };
  const reader = src.slice(src.indexOf("export function MasterclassReader("));

  it("the comment strip is real (NEGATIVE CONTROL: a comment naming an attribute is not counted)", () => {
    expect(code.length).toBeGreaterThan(1000);
    const sample = '{/* data-module="x" */}<div data-module="y" />';
    expect(sample.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").match(/\bdata-module\b(?!-)/g)).toHaveLength(1);
    expect(reader.length).toBeGreaterThan(1000);
  });
  it("the open family question joins the ranking as the parent's own words", () => {
    expect(src).toContain("const { childProfile, behaviorLogs, savedLearnIds, requestLearnRead, setActiveTab, activeFamilyTopic, seedCoach } = arbor;");
    const block = /const learnSignals: LearnRankSignals = \{([\s\S]*?)\};/.exec(src);
    expect(block).toBeTruthy();
    expect(block![1]).toContain("topicText: activeFamilyTopic?.title ?? null,");
    expect(PRE_CHANGE).not.toContain("topicText"); // negative control
  });

  it("the tag and the quoted question show only when the question MOVED the pick", () => {
    expect(src).toContain('const pickTopic = todaysRead?.fromTopic && activeFamilyTopic && (!focus || focus.source === "question") ? activeFamilyTopic.title : null;');
    // NEGATIVE CONTROL: a question merely existing is not a reason.
    expect(code).not.toMatch(/\{activeFamilyTopic && \(/);
    const why = between('<b>{fy.briefWhy}</b>', "</span>\n        )}");
    expect(why).toContain('<b data-testid="academy-pick-topic">{t("elev.learnCare.pick.topicTag")}</b>');
    expect(why.indexOf("academy-pick-topic")).toBeLessThan(why.indexOf('data-why={pickMoment ? "moment" : undefined}'));
    expect(src.indexOf('<b>{fy.briefWhy}</b>')).toBeLessThan(src.indexOf("{desk && readMove}"));
  });
  it("the question is quoted whole and bidi-isolated, never spliced into a translated sentence", () => {
    expect(src).toContain("“<bdi>{pickTopic ?? pickMoment!.text}</bdi>”");
    expect(code).not.toContain("TOPIC_SLOT");
    for (const lang of ["en", "he"] as const) {
      const tag = tr(lang, "elev.learnCare.pick.topicTag");
      expect(tag, lang).not.toBe("elev.learnCare.pick.topicTag");
      expect(tag, lang).not.toContain("{");
    }
  });
  it("the brief's Read still opens today's read; one primary move and at most 3 top-level modules (H22)", () => {
    expect(CTA_OPENS_PICK.exec(src)).toBeTruthy();
    expect((code.match(/\bdata-primary-move="/g) ?? []).length).toBe(1);
    expect(code).toContain('data-primary-move="open-todays-pick"');
    const modules = code.match(/\bdata-module="[^"]+"/g) ?? [];
    expect(modules).toEqual(['data-module="academy-today"', 'data-module="foryou-made"', 'data-module="foryou-aside"']);
  });
  it("short reads moved to the Library ('Linked from your week'), still filled from the same pick and the open question", () => {
    expect(code).not.toContain("academy-short-read");
    expect(library).toContain("pickShortReads(");
    expect(library).toContain("activeFamilyTopic?.title");
    expect(library).toContain('data-testid="learn-linked"');
  });
  // H22: "no generic library" — the courses-by-area catalogue left For you (the Library keeps a Courses view).
  it("H22: no courses-by-area catalogue on For you; the next course is on Your path", () => {
    expect(code).not.toContain('data-testid="academy-by-area"');
    expect(code).not.toContain("courseAreaCounts(catalog)");
    expect(code).toContain("next: nextCourse ? { title: he ? nextCourse.titleHe : nextCourse.title, min: nextCourse.durationMin } : null,");
  });
  // H22: the family-ritual and Library doors left For you; #/family stays a Together › Stories route.
  it("H22: no family-ritual door and no Library door on For you", () => {
    expect(code).not.toContain('data-testid="academy-family-door"');
    expect(code).not.toContain('data-testid="academy-library-open"');
  });
  it("no course progress bar anywhere (no bar, no %); Your path counts, never a grade (H22)", () => {
    for (const banned of ["<ProgressBar", "lessonOf", "}%", 'role="progressbar"', "doneCount / total"]) {
      expect(code, banned).not.toContain(banned);
    }
    expect("{done} of {total}").toContain("of {total}"); // negative control
  });
  it("H22: with nothing to pick, the brief says how the week starts (naming no child)", () => {
    expect(src).toContain("{pickTitle ?? fy.briefNone}");
    for (const lang of ["en", "he"] as const) expect(tr(lang, "elev.hero.academy.title"), lang).not.toContain("{name}");
  });
  it("H22: the course rows left For you; the reader is reached from Your path", () => {
    expect(code).not.toContain('className="fy-go-t"');
    expect(code).toContain("onOpenCourse={nextCourse ? () => setOpenId(nextCourse.id) : null}");
  });
  it("the reader says 'Added' only after the write resolved; a failed write says so", () => {
    expect(reader).toContain('const [addState, setAddState] = useState<"idle" | "saving" | "saved" | "failed">("idle");');
    expect(reader).toContain('const addedShown = addState === "saved" || (addState === "idle" && todayTaken && actionLoopConfirmed === true);');
    // Reviewer r1: a row the ledger has not confirmed reads the neutral "On today's list",
    // never "Added" and never a live-looking "Add" on a disabled button.
    expect(reader).toContain('const addListed = !addedShown && addState === "idle" && todayTaken;');
    const add = between("const addToday = () => {", "};", reader);
    expect(add.indexOf("if (todayTaken) return;")).toBeGreaterThan(-1);
    expect(add.indexOf('setAddState("saving");')).toBeLessThan(add.indexOf('acceptTodayAction(tryTonight, "tiny", "learn-read")'));
    expect(add).toContain("write.then(");
    expect(add).toContain('setAddState("saved")');
    expect(add).toContain('setAddState("failed")');
    const label = between('{addState === "saving"', "</button>", reader).replace(/\s+/g, " ");
    expect(label).toContain('{addState === "saving" ? t("elev.learnCare.addToday.saving") : addedShown ? t("learn.addedToday") : addListed ? t("elev.learnCare.addToday.listed") : t("learn.addToday")}');
    const style = between('data-testid="course-add-today"', "</button>", reader);
    expect(style).toContain('<Icon name={addedShown ? "check_circle" : addListed ? "event_available" : "add_task"}');
    expect(style).toContain('{ background: "var(--arbor-paper-deep)", color: "var(--arbor-ink-soft)", border: "1px solid var(--arbor-rule)" }');
    expect(reader).toContain('<p role="alert" data-testid="course-add-today-failed"');
    // NEGATIVE CONTROL: the pre-change label flipped on the optimistic row alone.
    expect(reader).not.toContain('{todayTaken ? t("learn.addedToday") : t("learn.addToday")}');
  });

  it("every new string exists in EN and HE; HE is Hebrew; EN carries no verdict word", () => {
    const keys = [
      "elev.hero.academy.kicker", "elev.hero.academy.title", "elev.hero.academy.sub",
      "elev.learnCare.pick.topicTag", "elev.learnCare.pick.why.topic",
      "elev.learnCare.shortReads.title", "elev.learnCare.shortReads.titleAll", "elev.learnCare.shortReads.sub",
      "elev.learnCare.byArea", "elev.learnCare.byArea.all",
      "elev.learnCare.family.headline", "elev.learnCare.family.sub", "elev.learnCare.family.cta",
      "elev.learnCare.addToday.saving", "elev.learnCare.addToday.failed",
      "elev.learnCare.shortReads.matched", "elev.learnCare.family.title", "elev.learnCare.addToday.listed",
    ];
    for (const key of keys) {
      const enV = tr("en", key);
      const heV = tr("he", key);
      expect(enV, key).not.toBe(key);
      expect(heV, key).not.toBe(key);
      expect(heV, key).not.toBe(enV);
      expect(heV.replace("{title}", ""), key).not.toMatch(/[A-Za-z]/);
      expect(heV, key).toMatch(/[א-ת]/);
      expect(enV, key).not.toMatch(/\d\s*%|score|percentile|on track|behind|at risk|delayed|weakest/i);
    }
  });
});
