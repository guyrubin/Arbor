/**
 * practiceDoors.copy.test.ts — the PARENT doors of the practice suite:
 * their module budgets (§3f row 2 / item 11) and their copy (OBJ-PRACTICE-02).
 *
 * Two defects, one file, because they share a cause: nobody was measuring
 * these surfaces.
 *
 *  1. BUDGETS. `surfaceContract` declares moduleBudget 2 for #/speech and
 *     #/feelings. Speech shipped eight top-level modules — the sound drill, the
 *     dose bar, the picker, Words & Express, Early reading and the progress
 *     tracker — and Feelings put three stat bubbles and a safety bar ABOVE its
 *     scenario, so the first answer tile rendered near the bottom of a 390
 *     phone. This file asserts the stamps (`data-module`, exactly one
 *     `data-primary-move`), the count against the declared budget, that the
 *     demoted capabilities still have a door (law 6), and that the move is
 *     stamped BEFORE the disclosure in source order.
 *
 *  2. COPY. `JourneyTab` was ~90 % hardcoded English and the Practice Studio
 *     launcher printed the ten Kid-Mode world names as English literals, so a
 *     Hebrew parent read "Sound Lab" and "Historical progression" on a
 *     right-to-left page. There was no key to fall back FROM.
 *
 * Source-order is a proxy, not a pixel: the rendered 390 px measurement stays
 * the orchestrator's. The proxy is what a repo test can actually hold.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contractFor } from "./surfaceContract";
import { en as doorsEn, he as doorsHe } from "./i18nElevation/practiceDoors";
import { elevationEn, elevationHe } from "./i18nElevation";
import { translate } from "./i18n";
import { STUDIO_WORLDS, studioCountKey, type StudioCountSource, studioWorldsForChild } from "../components/practice/studioWorlds";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8").replace(/\r\n/g, "\n");
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

const SPEECH = stripComments(read("components/practice/SpeechCoachTab.tsx"));
const FEELINGS = stripComments(read("components/practice/FeelingsLabTab.tsx"));
const JOURNEY = stripComments(read("components/practice/JourneyTab.tsx"));
// B-PLAY-02: the world list moved to components/practice/studioWorlds.ts.
// Parity 9 Oct: #/practice is Together (components/companion/TogetherView.tsx).
// v10.1: #/practice is Together › Routines only; the world launcher (games,
// previews, hand-over, away ideas) moved to Together › Play
// (components/together/PlayStudio.tsx), rendered by #/daily-play (DailyPlayTab).
const TOGETHER = stripComments(read("components/companion/TogetherView.tsx"));
const PLAY_STUDIO = stripComments(read("components/together/PlayStudio.tsx"));
const DAILY_PLAY = stripComments(read("components/tabs/DailyPlayTab.tsx"));
const STUDIO = PLAY_STUDIO + stripComments(read("components/practice/studioWorlds.ts"));

const countOf = (src: string, re: RegExp) => (src.match(re) || []).length;
const MODULE = /\bdata-module=/g;
// B-PLAY-24 (gate): the stamp may be the attribute form or the ONE shared object literal
// (`START_WORLD_STAMP`); either way the leaf carries the name exactly once (check:framework rule).
const MOVE = /\bdata-primary-move\b(?!-)/g;

/* ── 1 · budgets ──────────────────────────────────────────────────────────── */

describe("§3f row 2 — the speech and feelings doors are inside their budget", () => {
  const cases: { route: "speech" | "feelings"; src: string; move: string }[] = [
    { route: "speech", src: SPEECH, move: "complete-speech-round" },
    { route: "feelings", src: FEELINGS, move: "open-world-door" },
  ];

  for (const { route, src, move } of cases) {
    it(`#/${route} stamps at most its declared moduleBudget of modules`, () => {
      const budget = contractFor(route)!.moduleBudget;
      expect(budget).toBe(2);
      expect(countOf(src, MODULE), `#/${route} stamps more modules than its budget`).toBeLessThanOrEqual(budget);
      expect(countOf(src, MODULE)).toBeGreaterThan(0);
    });

    it(`#/${route} declares exactly one primary move, and it is the contract's`, () => {
      expect(countOf(src, MOVE)).toBe(1);
      expect(src).toContain(`data-primary-move="${move}"`);
      expect(contractFor(route)!.primaryMove).toBe(move);
    });

    it(`#/${route} stamps the move BEFORE the demoted disclosure`, () => {
      const moveAt = src.indexOf("data-primary-move=");
      const detailsAt = src.indexOf("<details");
      expect(detailsAt, `#/${route} has no disclosure`).toBeGreaterThan(-1);
      expect(moveAt).toBeLessThan(detailsAt);
    });
  }

  it("speech keeps Words & Express and Early reading — demoted, never deleted (law 6)", () => {
    const detailsAt = SPEECH.indexOf('<details data-module="speech-more"');
    expect(detailsAt).toBeGreaterThan(-1);
    const inside = SPEECH.slice(detailsAt);
    expect(inside).toContain('t("prac.lang.title")');
    expect(inside).toContain("<EarlyReadingTrack");
    // CARE-03 (CAP-Speech "no speech measure"): the per-sound progress card is gone;
    // the parent is sent to the therapist's home practice in Care instead.
    expect(inside).not.toContain('t("prac.speech.progress.title"');
    expect(SPEECH).toContain('data-testid="speech-care-practice"');
    expect(SPEECH).toContain('goToRoute("consult", { view: "practice", who: "slp" })');
  });

  it("feelings keeps the emotion library and the calm-down drills, behind one disclosure", () => {
    const detailsAt = FEELINGS.indexOf('<details data-module="feelings-toolkit"');
    expect(detailsAt).toBeGreaterThan(-1);
    const inside = FEELINGS.slice(detailsAt);
    expect(inside).toContain('t("elev.practice.feelings.why.title")');
    expect(inside).toContain('t("elev.practice.feelings.calm.title")');
    expect(inside).toContain("BREATHING_PATTERNS.map");
    expect(inside).toContain("CALM_TOOLS.map");
  });

  it("feelings puts the door ABOVE the counts and the safety note", () => {
    const tiles = FEELINGS.indexOf('data-primary-move="open-world-door"');
    // W2-SHELLPLAY r1: the count line is plural-keyed now.
    const counts = FEELINGS.indexOf('"elev.practice.feelings.count.rounds.one"');
    const trust = FEELINGS.indexOf("<TrustSafetyBar");
    expect(tiles).toBeGreaterThan(-1);
    expect(tiles).toBeLessThan(counts);
    expect(counts).toBeLessThan(trust);
  });

  it("the three stat bubbles are gone from the feelings door", () => {
    expect(FEELINGS).not.toContain("<StatBubble");
    expect(FEELINGS).not.toContain("StatBubble,");
  });

  it("NEGATIVE CONTROL: the pre-fix order (stats and safety bar above the drill) fails the order rule", () => {
    const preFix = `
      <TrustSafetyBar note="…" />
      <div className="grid grid-cols-3 gap-3"><StatBubble /></div>
      <div className="grid" data-primary-move="complete-feelings-scenario">{emotionTiles}</div>`;
    const trust = preFix.indexOf("<TrustSafetyBar");
    const tiles = preFix.indexOf("data-primary-move=");
    expect(tiles).toBeGreaterThan(trust); // i.e. the move is BELOW the note — the defect
    expect(preFix).toContain("<StatBubble");
  });

  it("NEGATIVE CONTROL: a fixture with budget+1 modules is over budget", () => {
    const overBudget = `<section data-module="a" /><section data-module="b" /><section data-module="c" />`;
    expect(countOf(overBudget, MODULE)).toBeGreaterThan(contractFor("feelings")!.moduleBudget);
  });
});

/* ── 2 · the shared key module ────────────────────────────────────────────── */

describe("practiceDoors — EN and HE land together (law 7)", () => {
  it("every key exists in both languages", () => {
    expect(Object.keys(doorsHe).sort()).toEqual(Object.keys(doorsEn).sort());
  });

  it("every key is elev.* namespaced and non-empty in both", () => {
    for (const [key, value] of Object.entries(doorsEn)) {
      expect(key.startsWith("elev."), key).toBe(true);
      expect(value.trim().length, key).toBeGreaterThan(0);
      expect(doorsHe[key].trim().length, key).toBeGreaterThan(0);
    }
  });

  it("the module is REGISTERED — the keys resolve through the merged dictionaries", () => {
    for (const key of Object.keys(doorsEn)) {
      expect(elevationEn[key], `${key} missing from elevationEn — register practiceDoors in i18nElevation/index.ts`).toBe(doorsEn[key]);
      expect(elevationHe[key], `${key} missing from elevationHe`).toBe(doorsHe[key]);
    }
  });

  it("the Hebrew half is transcreated, not the English string copied through", () => {
    const identical = Object.keys(doorsEn).filter((k) => doorsEn[k] === doorsHe[k]);
    expect(identical, `these HE values are still the English string: ${identical.join(", ")}`).toEqual([]);
    // …and it is actually Hebrew script, not transliteration.
    for (const [key, value] of Object.entries(doorsHe)) {
      expect(/[֐-׿]/.test(value), `${key} carries no Hebrew script`).toBe(true);
    }
  });

  it("interpolation placeholders match between EN and HE", () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(doorsEn)) {
      expect(vars(doorsHe[key]), key).toEqual(vars(doorsEn[key]));
    }
  });

  it("law 1: no key states a verdict about the child", () => {
    const VERDICT = /\b(?:behind|ahead|delayed?|at risk|weakest|below average|percentile|score|grade)\b/i;
    const offenders = Object.entries(doorsEn).filter(([, v]) => VERDICT.test(v));
    expect(offenders.map(([k]) => k)).toEqual([]);
  });
});

/* ── 3 · the doors actually use the keys ──────────────────────────────────── */

describe("OBJ-PRACTICE-02 — the practice doors speak both languages", () => {
  it("JourneyTab routes its own scaffolding through t()", () => {
    for (const key of [
      "elev.practice.journey.activeDays",
      "elev.practice.journey.objectivesDone",
      "elev.practice.journey.badgesLabel",
      "elev.practice.journey.week.title",
      "elev.practice.journey.week.today",
      "elev.practice.journey.mission.done",
      "elev.practice.journey.mission.markDone",
      "elev.practice.journey.extra",
      "elev.practice.journey.objectives.title",
      "elev.practice.journey.objectives.start",
      "elev.practice.journey.objectives.note",
      "elev.practice.journey.objectives.completed",
      "elev.practice.journey.objectives.tap",
      "elev.practice.journey.achievements.title",
      "elev.practice.journey.history.title",
      "elev.practice.journey.history.empty",
      "elev.practice.journey.history.noticed",
    ]) {
      expect(JOURNEY, `JourneyTab never calls t("${key}")`).toContain(`"${key}"`);
    }
  });

  it("NEGATIVE CONTROL: the pre-fix literals are gone from JourneyTab", () => {
    for (const literal of [
      '"This week"',
      '"Achievements"',
      '"Historical progression"',
      '"Mark done"',
      '"Aimed extra"',
      '"Start these"',
      '"Tap to mark complete"',
      "Active practice days this week",
      "Monthly objectives done",
      "Effort badges earned",
    ]) {
      expect(JOURNEY, `JourneyTab still hardcodes ${literal}`).not.toContain(literal);
    }
  });

  it("the launcher names its Kid-Mode worlds from the dictionary, not literals", () => {
    expect(STUDIO).toContain("elev.practice.world.kid.");
    for (const literal of ['"Sound Lab"', '"Mind Vault"', '"Spell Forge"', '"Beat Keeper"', '"Story Quest"']) {
      expect(STUDIO, `PracticeStudioTab still hardcodes ${literal}`).not.toContain(literal);
    }
  });

  it("Comics titles its own door from nav.tab.comics, not an English literal", () => {
    const comics = stripComments(read("components/tabs/ComicsTab.tsx"));
    expect(comics).toContain('t("nav.tab.comics")');
    expect(comics).not.toContain('title="Hero Comics"');
  });
});

/* ── 4 · item 6 / IA-02: the routes this batch owns are stamped ───────────── */

/**
 * `data-module` and `data-primary-move` occurred ZERO times in src/components
 * before this wave, so `surfaceContract`'s moduleBudget and primaryMove were
 * declarations nothing could measure. Every route in this batch now stamps its
 * top-level sibling modules and exactly one declared control.
 *
 * Counting in source, not in a DOM: there is no jsdom here, and a stamp that
 * is not in the file cannot be in the page. The rendered sweep (module count at
 * 390 px, the move above the fold) stays the orchestrator's, against these
 * same attributes. Note the count is a CEILING check — a module inside a
 * conditional branch renders sometimes and never raises the total.
 */
const STAMPED_ROUTES: { route: string; file: string; move: string }[] = [
  // v10.1: Together › Routines; each routine card spreads the ONE START_ROUTINE_MOVE literal.
  { route: "practice", file: "components/companion/TogetherView.tsx", move: "start-routine" },
  { route: "speech", file: "components/practice/SpeechCoachTab.tsx", move: "complete-speech-round" },
  { route: "mimic", file: "components/practice/MimicStudioTab.tsx", move: "complete-mimic-round" },
  { route: "feelings", file: "components/practice/FeelingsLabTab.tsx", move: "open-world-door" },
  { route: "journey", file: "components/practice/JourneyTab.tsx", move: "complete-mission" },
  { route: "adventures", file: "components/practice/AdventuresTab.tsx", move: "open-story-quest" },
  { route: "stories", file: "components/tabs/HeroJourneyTab.tsx", move: "read-tonights-story" },
  { route: "bedtime-stories", file: "components/tabs/BedtimeStoriesTab.tsx", move: "generate-bedtime-story" },
  { route: "comics", file: "components/tabs/ComicsTab.tsx", move: "open-comic" },
];

describe("item 6 (IA-02) — every route in this batch stamps its contract", () => {
  for (const { route, file, move } of STAMPED_ROUTES) {
    const src = stripComments(read(file));

    it(`#/${route} stamps at least one data-module, and no more than its budget`, () => {
      const contract = contractFor(route as Parameters<typeof contractFor>[0])!;
      const modules = countOf(src, MODULE);
      expect(modules, `${file} stamps no module`).toBeGreaterThan(0);
      expect(
        modules,
        `${file} stamps ${modules} modules; #/${route} declares a budget of ${contract.moduleBudget}`,
      ).toBeLessThanOrEqual(contract.moduleBudget);
    });

    it(`#/${route} stamps exactly one data-primary-move, and it is "${move}"`, () => {
      expect(countOf(src, MOVE), `${file} must carry exactly one primary-move stamp`).toBe(1);
      expect(src).toContain(`"${move}"`);
      expect(contractFor(route as Parameters<typeof contractFor>[0])!.primaryMove).toBe(move);
    });
  }

  it("#/daily-play (Together › Play) stamps its modules across the tab and PlayStudio within budget, and exactly one move, log-play", () => {
    // v10.1: the games and together ideas Together used to stamp now render on #/daily-play
    // from PlayStudio.tsx, so the route's modules are the sum of both files.
    const contract = contractFor("daily-play")!;
    const modules = countOf(DAILY_PLAY, MODULE) + countOf(PLAY_STUDIO, MODULE) + 1; // + the H19 frame
    // H19 (Arbor 2.0 R2): +1 for the Together frame (components/together/TogetherFrame.tsx), stamped once.
    expect(contract.moduleBudget).toBe(6);
    expect(modules).toBeGreaterThan(0);
    expect(modules).toBeLessThanOrEqual(contract.moduleBudget);
    expect(PLAY_STUDIO).toContain('data-module="play-games"');
    expect(PLAY_STUDIO).toContain('data-module="play-together-ideas"');
    expect(countOf(DAILY_PLAY, MOVE) + countOf(PLAY_STUDIO, MOVE)).toBe(1);
    // TOGETHER-01 re-pin: the frame is the page; the move rides on the first game card's one action
    // (it opens the game, where it is logged); the picks stay a module in the "More games" sheet.
    expect(DAILY_PLAY).toContain('const LOG_PLAY_MOVE = { "data-primary-move": "log-play" } as const;');
    expect(DAILY_PLAY).toContain("...(i === 0 ? { moveProps: LOG_PLAY_MOVE } : {})");
    expect(DAILY_PLAY).toContain('data-module="play-picks"');
    expect(contract.primaryMove).toBe("log-play");
  });

  it("NEGATIVE CONTROL: an unstamped leaf and a double-stamped leaf both fail", () => {
    expect(countOf("<div className='x' />", MODULE)).toBe(0);
    expect(countOf('<a data-primary-move="x" /><b data-primary-move="y" />', MOVE)).toBe(2);
  });
});

/**
 * B-PLAY-02 — Practice tile counts tell the truth. The Feelings tile counted
 * every practiceEvents row of every kind, and every world said "sessions"
 * whatever it counted. Fixture: 5 Beat Keeper rounds, 0 Feelings rounds.
 */
describe("B-PLAY-02 · per-world count and unit", () => {
  const ev = (kind: string, i: number) => ({ id: `${kind}-${i}`, kind, timestamp: "2026-10-01T10:00:00Z" });
  const fixture = (events: { id: string; kind: string; timestamp: string }[]): StudioCountSource =>
    ({ speech: { items: [] }, mimic: { items: [] }, adventures: { items: [] }, events: { items: events } } as unknown as StudioCountSource);
  const world = (id: string) => STUDIO_WORLDS.find((w) => w.id === id)!;
  const chip = (lang: "en" | "he", id: string, d: StudioCountSource) => {
    const n = world(id).count(d);
    return n > 0 ? translate(lang, studioCountKey(world(id).unit, n), { n }) : null;
  };

  it("5 Beat Keeper rounds render '5 rounds' on Beat Keeper and no chip on Feelings (EN + HE)", () => {
    const d = fixture([0, 1, 2, 3, 4].map((i) => ev("rhythm", i)));
    expect(chip("en", "beat", d)).toBe("5 rounds");
    expect(chip("he", "beat", d)).toBe("5 סבבים");
    expect(chip("en", "feelings", d)).toBeNull();
    expect(chip("he", "feelings", d)).toBeNull();
  });

  it("Feelings counts emotion-id | emotion-why | calm only", () => {
    const d = fixture([ev("emotion-id", 1), ev("emotion-why", 2), ev("calm", 3), ev("memory", 4), ev("pattern", 5), ev("phonics", 6), ev("vocab-naming", 7)]);
    expect(world("feelings").count(d)).toBe(3);
  });

  it("plural keys for 1 vs many, every unit, both locales", () => {
    for (const unit of ["tries", "rounds", "stories"] as const) {
      for (const lang of ["en", "he"] as const) {
        const one = translate(lang, studioCountKey(unit, 1), { n: 1 });
        const many = translate(lang, studioCountKey(unit, 3), { n: 3 });
        expect(one, `${lang} ${unit}.one`).not.toBe(studioCountKey(unit, 1));
        expect(many, `${lang} ${unit}`).not.toBe(studioCountKey(unit, 3));
        expect(one).not.toContain("{n}");
        expect(many).toContain("3");
      }
    }
    expect(translate("en", studioCountKey("rounds", 1), { n: 1 })).toBe("1 round");
    expect(translate("he", studioCountKey("rounds", 1), { n: 1 })).toBe("סבב אחד");
  });

  it("no world says 'sessions' any more", () => {
    // v10.1: the world tiles moved to Together › Play (PlayStudio.tsx).
    expect(PLAY_STUDIO).not.toContain("practice.studio.sessions");
    expect(TOGETHER).not.toContain("practice.studio.sessions");
    expect(translate("en", "practice.studio.sessions")).toBe("practice.studio.sessions");
  });
});

describe("B-PLAY-05 + W2-SHELLPLAY critic r1 — ONE sentence on the Practice door", () => {
  // v10.1: the play door (tiles, previews, hand-over) is Together › Play, PlayStudio.tsx.
  const studio = readFileSync(path.join(here, "..", "components", "together", "PlayStudio.tsx"), "utf8").replace(/\r\n/g, "\n");
  const tEn = (key: string, vars?: Record<string, string | number>) => translate("en", key, vars);
  const tHe = (key: string, vars?: Record<string, string | number>) => translate("he", key, vars);
  // Thursday 1 Oct 2026, 16:00 UTC; "now" is the next day.
  const T0 = Date.parse("2026-10-01T16:00:00Z");
  const NOW = T0 + 26 * 3_600_000;
  const after = (min: number) => new Date(T0 + min * 60_000).toISOString();
  const base = {
    ledgers: { speech: [after(1), after(2)], practice: [after(4)] },
    stories: [{ title: "Little David", completedAt: after(9) }],
    sinceMs: T0,
    sinceIsFallback: false,
    nowMs: NOW,
    childName: "Maya",
  };

  it("one unit, a named day, one isolated title (EN)", async () => {
    const { doorSinceSentence } = await import("./kidExitRecap");
    const { withChildSignals } = await import("./i18nElevation/childsignals");
    const s = doorSinceSentence({ ...base, uiLang: "en", gender: "girl", t: withChildSignals(tEn, false) })!;
    expect(s.rounds).toBe(3);
    expect(s.title).toBe("Little David");
    const text = s.before + s.title + s.after;
    expect(text).toBe("Since Thursday, Maya played 3 times and finished Little David.");
    // never the old log-entry shape ("Maya: Completed 3 …") or mixed units
    expect(text).not.toMatch(/: Completed|games|speech practice/);
  });

  it("Hebrew takes the verb's gender from the profile — never a slash", async () => {
    const { doorSinceSentence } = await import("./kidExitRecap");
    const { withChildSignals } = await import("./i18nElevation/childsignals");
    const t = withChildSignals(tHe, true);
    const he = { ...base, childName: "מאיה", uiLang: "he" as const, t };
    const girl = doorSinceSentence({ ...he, gender: "girl" })!;
    const boy = doorSinceSentence({ ...he, gender: "boy" })!;
    const none = doorSinceSentence({ ...he, gender: undefined })!;
    expect(girl.before).toContain("שיחקה");
    expect(girl.before).toContain("וסיימה");
    expect(boy.before).toContain("שיחק ");
    for (const s of [girl, boy, none]) {
      const text = s.before + s.after;
      expect(text).not.toMatch(/\//);
      expect(text).not.toMatch(/[A-Za-z]/);
      expect(s.title).toBe("Little David");
    }
  });

  it("the window is named: fallback = the last 7 days; same day = today", async () => {
    const { doorSinceSentence } = await import("./kidExitRecap");
    const fb = doorSinceSentence({ ...base, sinceIsFallback: true, uiLang: "en", t: tEn })!;
    expect(fb.before.startsWith("In the last 7 days, ")).toBe(true);
    const today = doorSinceSentence({ ...base, nowMs: T0 + 60 * 60_000, uiLang: "en", t: tEn })!;
    expect(today.before.startsWith("Today, ")).toBe(true);
  });

  it("day 0 (or nothing since the session began) renders nothing", async () => {
    const { doorSinceSentence } = await import("./kidExitRecap");
    const quiet = { ...base, uiLang: "en" as const, t: tEn };
    expect(doorSinceSentence({ ...quiet, ledgers: {}, stories: [] })).toBeNull();
    expect(doorSinceSentence({ ...quiet, ledgers: { speech: [after(-5)] }, stories: [{ title: "Old", completedAt: after(-60) }] })).toBeNull();
  });

  it("count-only keys: no score, %, streak or correctness in the new copy", () => {
    for (const dict of [doorsEn, doorsHe]) {
      const keys = Object.keys(dict).filter((k) => k.startsWith("elev.practice.door.sentence.") || k.startsWith("elev.practice.door.when.") || k.startsWith("elev.practice.door.rounds."));
      expect(keys.length).toBe(14);
      for (const key of keys) expect(dict[key]).not.toMatch(/%|score|streak|correct|right|wrong|ציון|רצף|נכון/i);
    }
  });

  it("v3 F-TOG-1: Together's hero carries no since sentence; the play window still falls back to a week", () => {
    // v3 F-TOG-1 re-pin: the since-line left Together's hero (the v3 mock's hero is
    // kicker, title, sub, one move and the studio doors). Kid-world moments surface
    // in Now and Moments; the sentence builder above stays covered for its next home.
    // v10.1: the together-invitation hero itself is gone (Routines opens on the guide
    // and the day map), so the hero slice is dropped; neither Together screen renders
    // the since line, and Play's count window still falls back to a week.
    for (const src of [TOGETHER, stripComments(studio), DAILY_PLAY]) {
      expect(src).not.toContain('data-testid="together-since"');
      expect(src).not.toContain("doorSinceSentence(");
    }
    expect(TOGETHER).not.toContain('data-module="together-invitation"');
    expect(studio).toContain("sinceMs: lastKidSessionStartedAt() ?? Date.now() - SINCE_LAST_PLAY_FALLBACK_MS");
  });

  it("the way into play is the gate card's Start playing; each Together screen stamps its move ONCE, never on the game grid", () => {
    const src = stripComments(studio);
    expect(src).not.toMatch(/--gradient-cta|--arbor-gradient-primary/);
    // v10.1: PlayStudio stamps no move; Play's one move is log-play (DailyPlayTab, TOGETHER-01: on the
    // first game card), and Routines' one move is start-routine (TogetherView), replacing choose-together.
    expect(src.match(/\bdata-primary-move\b/g)).toBeNull();
    expect(DAILY_PLAY.match(/\bdata-primary-move\b/g)).toHaveLength(1);
    expect(DAILY_PLAY).toContain('{ "data-primary-move": "log-play" }');
    expect(TOGETHER.match(/\bdata-primary-move\b/g)).toHaveLength(1);
    expect(TOGETHER).toContain('{ "data-primary-move": "start-routine" }');
    expect(TOGETHER).not.toContain("choose-together");
    // v3 F-TOG-1 re-pin: the hand-over left the hero for the gate card.
    expect(src).toContain('className="pl-btn ink" data-testid="together-start-playing"');
    expect(src).not.toMatch(/className="pl-gm[^"]*"[^>]*data-primary-move/);
  });

  it("one count of play per screen: the phone hub line is quiet on practice / feelings / adventures", () => {
    const shell = read("components/layout/Shell.tsx");
    expect(shell).not.toContain('t("nav.sub." + hubSubKey');
  });

  it("B-KID-11: a kid-capable tile opens ITS world through the seam and says so; Word World alone opens a parent tab", async () => {
    const src = stripComments(studio);
    expect(src).not.toContain("practice.studio.openKidmode");
    expect(src).not.toMatch(/\bopenKidMode\(/);
    expect(src).toContain("requestKidMode(parentDoorTarget(world.id))");
    // Parity 9 Oct: Together's preview says it before anything opens (v10.1: Play's preview).
    expect(src).toContain('opensInKidMode(preview.world) ? t("companion.together-view.when-you-are-ready-enter-the-child-area-yo")');
    expect(translate("en", "elev.practice.studio.opensWorld", { world: "Sound Lab" })).toBe("Opens Sound Lab in Kid Mode");
    expect(translate("he", "elev.practice.studio.opensWorld", { world: "מעבדת הצלילים" })).not.toMatch(/[A-Za-z]/);
    const { opensInKidMode } = await import("../components/practice/studioWorlds");
    const parentTab = STUDIO_WORLDS.filter((w) => !opensInKidMode(w)).map((w) => w.id);
    expect(parentTab).toEqual(["word-world"]);
    // NEGATIVE CONTROL: a tile that names a parent tab is never sent to Kid Mode
    expect(opensInKidMode({ ...STUDIO_WORLDS[0], tabNameKey: "nav.tab.language" })).toBe(false);
  });

  it("the start-world stamp never lands on a world that cannot keep its promise in Hebrew", async () => {
    const { worksInLanguage, stampWorldId } = await import("../components/practice/studioWorlds");
    expect(stampWorldId("en")).toBe("speech");
    expect(stampWorldId("he")).not.toBe("speech");
    expect(worksInLanguage(STUDIO_WORLDS.find((w) => w.id === stampWorldId("he"))!, "he")).toBe(true);
  });

  it("SHIP-FIX r3: the stamped world is tile 1 in EN and HE, opens a world the child plays, and EN keeps the registry order", async () => {
    const { stampWorldId, orderedStudioWorlds, opensInKidMode, worksInLanguage } = await import("../components/practice/studioWorlds");
    for (const lang of ["en", "he"] as const) {
      const order = orderedStudioWorlds(lang);
      expect(order[0].id, lang).toBe(stampWorldId(lang));
      expect(opensInKidMode(order[0]), lang).toBe(true);
      expect(worksInLanguage(order[0], lang), lang).toBe(true);
      expect(order.map((w) => w.id).sort()).toEqual(STUDIO_WORLDS.map((w) => w.id).sort());
      // a world that cannot keep its promise in this language goes last
      const firstBroken = order.findIndex((w) => !worksInLanguage(w, lang));
      if (firstBroken >= 0) expect(order.slice(firstBroken).every((w) => !worksInLanguage(w, lang))).toBe(true);
    }
    expect(stampWorldId("he")).toBe("feelings");
    expect(orderedStudioWorlds("en").map((w) => w.id)).toEqual(STUDIO_WORLDS.map((w) => w.id));
    expect(orderedStudioWorlds("he").at(-1)!.id).toBe("speech");
    // the page renders THAT order and stamps from THAT helper
    // B-PLAY-24: the page reads ONE seam that filters THAT order by the child's
    // band and stamps from THAT helper; for a child every world fits (5 y), the
    // list and the stamp are exactly orderedStudioWorlds / stampWorldId.
    // Parity 9 Oct: Together lists THAT order; its one move is choose-together, so it reads no stamp.
    expect(studio).toContain("const { worlds } = studioWorldsForChild(lang, childProfile);");
    for (const lang of ["en", "he"] as const) {
      const five = { age: 5, ageMonths: 62, ageMonthsAsOf: new Date().toISOString().slice(0, 10) };
      const seam = studioWorldsForChild(lang, five);
      expect(seam.worlds.map((w) => w.id), lang).toEqual(orderedStudioWorlds(lang).map((w) => w.id));
      expect(seam.stampId, lang).toBe(stampWorldId(lang));
    }
    // v4 re-pin: the All filter (and its three-world preview) is gone; Play lists every world in THAT order.
    expect(stripComments(studio)).toContain("{worlds.map((world) =>");
    expect(stripComments(studio)).not.toContain("STUDIO_WORLDS.map(");
    // NEGATIVE CONTROL: the r3 rule (first world that works in HE) stamped the parent-tab tile 2
    expect(STUDIO_WORLDS.find((w) => worksInLanguage(w, "he"))!.id).toBe("word-world");
    expect(STUDIO_WORLDS.findIndex((w) => w.id === "word-world")).toBe(1);
  });

  it("SHIP-FIX r3: in Hebrew the Sound Lab tile never sends the child into the English drill, and its preview says so", () => {
    const src = stripComments(studio);
    // Parity 9 Oct: Together opens a world that does not work in the UI language on its parent tab.
    expect(src).toContain("const direct = (!opensInKidMode(world) || !worksInLanguage(world, lang)) && !!world.tab;");
    expect(src).toContain('!worksInLanguage(preview.world, lang) ? t("companion.together-view.this-voice-game-is-currently-in-english-op")');
    expect(STUDIO_WORLDS.find((w) => w.id === "speech")!.fallbackTabNameKey).toBe("nav.tab.speech");
    expect(translate("he", "companion.together-view.this-voice-game-is-currently-in-english-op")).not.toMatch(/[A-Za-z]/);
    expect(translate("en", "companion.together-view.this-voice-game-is-currently-in-english-op")).toContain("English");
  });
});

describe("W2-SHELLPLAY r2 · practice — the door tells the truth about the gate and the tiles", () => {
  // v10.1: the gate card and the tiles moved to Together › Play (PlayStudio.tsx).
  const studio = PLAY_STUDIO;
  const CANT_EXIT = /can't exit|cannot exit|לא יכול לצאת|לא יכולה לצאת/;

  it("G0: no can't-exit claim renders while no PIN is set (door sub, chip, topbar pill)", () => {
    for (const lang of ["en", "he"] as const) {
      expect(translate(lang, "practice.studio.kidmode.sub")).not.toMatch(CANT_EXIT);
      expect(translate(lang, "elev.practice.door.gated")).not.toMatch(CANT_EXIT);
      expect(translate(lang, "elev.kidmode.gated")).not.toMatch(CANT_EXIT);
    }
    expect(translate("en", "elev.practice.door.gated")).toBe("Grown-up gate");
    // Parity 9 Oct: Together's play note says what the PIN does only once one is set.
    expect(studio).toContain('pinSet ? t("companion.together-view.you-choose-when-to-enter-play-your-pin-pro") : t("companion.together-view.play-opens-in-the-child-area-set-a-pin-to")');
    for (const lang of ["en", "he"] as const) expect(translate(lang, "companion.together-view.play-opens-in-the-child-area-set-a-pin-to")).not.toMatch(CANT_EXIT);
    // v3 F-TOG-1 re-pin: the Kid Mode chips moved to Settings › PIN.
    expect(stripComments(read("components/layout/ParentalGatePanel.tsx"))).toContain('pinSet ? "elev.practice.door.locked" : "elev.practice.door.gated"');
    expect(studio).toContain("const pinSet = Boolean(readParentPin());");
    // B-SHELL-35: the top-bar pill that printed elev.kidmode.* is gone; Together's hand-over
    // (above) is the door, and it names the PIN only once one is set.
    expect(existsSync(path.join(SRC, "components/layout/KidModeButton.tsx"))).toBe(false);
    // NEGATIVE CONTROL: the locked variants DO carry the claim — rendering them
    // unconditionally is exactly the defect.
    expect(translate("en", "practice.studio.kidmode.subLocked")).toMatch(CANT_EXIT);
    expect(translate("he", "elev.kidmode.locked")).toMatch(CANT_EXIT);
  });

  it("no world skill line promises instant feedback (both locales)", () => {
    const INSTANT = /instant|immediate|feedback|מיידי|משוב/i;
    for (const w of STUDIO_WORLDS) {
      for (const lang of ["en", "he"] as const) {
        expect(translate(lang, `practice.world.${w.key}.skill`), `${lang} ${w.key}`).not.toMatch(INSTANT);
      }
    }
    expect("Articulation and sound practice with instant, friendly feedback.").toMatch(INSTANT); // negative control
  });

  it("one counter: the door total is the sum of the tile chips over ONE window; orphan kinds are in neither", async () => {
    const { studioCountsSince } = await import("../components/practice/studioWorlds");
    const T = Date.parse("2026-10-01T10:00:00Z");
    const at = (min: number) => new Date(T + min * 60_000).toISOString();
    const ev = (kind: string, min: number) => ({ kind, timestamp: at(min) }) as never;
    const d = {
      speech: { items: [{ timestamp: at(5) }, { timestamp: at(-60) }] as never[] },
      mimic: { items: [] as never[] },
      adventures: { items: [] as never[] },
      events: { items: [ev("emotion-id", 1), ev("vocab-naming", 2), ev("rhythm", 3), ev("mood-checkin", 4), ev("rhythm", -10)] },
    } as StudioCountSource;
    const c = studioCountsSince(d, T);
    expect(c.byWorld.feelings).toBe(1);
    expect(c.byWorld.beat).toBe(1);
    expect(c.byWorld.speech).toBe(1);
    expect(c.total).toBe(Object.values(c.byWorld).reduce((a, b) => a + b, 0));
    expect(c.total).toBe(3); // vocab-naming + mood-checkin are no world's — in neither
    // the page reads the Games chips from this one counter (v3 F-TOG-1 re-pin:
    // the door sentence that also read its total left Together's hero).
    // v10.1: the in-page "games" filter became the shell's pills, so the chip reads
    // the counter directly (and only once the four ledgers have loaded).
    expect(studio).toContain("const n = counts.byWorld[world.id] ?? 0;");
    expect(studio).toContain('{playLoaded && n > 0 && <span className="tg-rnd" style={{ marginInlineStart: 6 }} data-testid="together-world-count">');
    expect(studio).toContain("studioCountsSince({ speech: practiceData.speech, mimic: practiceData.mimic, adventures: practiceData.adventures, events: practiceData.events }, playWindow.sinceMs)");
    expect(studio).not.toContain("world.count(data)");
  });

  it("the type scale: no orphan text-[…] sizes on the Practice screen", () => {
    expect(studio).not.toMatch(/text-\[\d/);
    expect(TOGETHER).not.toMatch(/text-\[\d/);
  });

});

describe("W2-SHELLPLAY r1 · #/speech — the round is scored on the fold, in one neutral treatment", () => {
  const speech = stripComments(read("components/practice/SpeechCoachTab.tsx"));
  const parent = speech.slice(speech.indexOf("if (!kidMode) {"), speech.indexOf('<details data-module="speech-more"'));

  it("the turn row sits inside the target card, BEFORE Record (CARE-03: no consent door, nothing leaves the device)", () => {
    const row = parent.indexOf('data-primary-move="complete-speech-round"');
    expect(row).toBeGreaterThan(-1);
    expect(row).toBeGreaterThan(parent.indexOf('t("prac.speech.next")'));
    expect(row).toBeLessThan(parent.indexOf('t("prac.speech.record", { name: first })'));
    // CARE-03 / A2-06: the recogniser and its consent door are gone; the
    // recording is local listen-back, said so in one line after Record.
    expect(parent).not.toContain('data-testid="speech-consent-door"');
    expect(parent.indexOf('t("prac.speech.recordLocal")')).toBeGreaterThan(parent.indexOf('t("prac.speech.record", { name: first })'));
  });

  it("law 1: no hue carries correctness; 44 px; NO gradient on the turn row (critic r2)", () => {
    // CARE-03: the Said it / Almost / Not yet rating is gone — one neutral turn move.
    expect(parent).not.toContain("RESULT_BTN");
    expect(parent).not.toContain('t("prac.speech.howDidItSound")');
    expect(parent).not.toMatch(/speech-result-/);
    const row = parent.slice(parent.indexOf('data-testid="speech-turn-row"'), parent.indexOf('data-testid="speech-almost-line"'));
    expect(row).toContain('data-testid="speech-said-together"');
    expect(row).not.toMatch(/green-soft|yellow-soft|pink-soft|green-ink|yellow-ink|pink-ink/);
    expect(row).toContain("min-h-[44px]");
    expect(row).not.toContain("--gradient-cta");
    expect(row).not.toMatch(/b\.result === "got"\s*\?/);
    // the page's one gradient is the Hebrew door CTA (the EN page has none)
    expect((parent.match(/--gradient-cta/g) || []).length).toBe(1);
    const door = parent.slice(parent.indexOf('data-testid="speech-he-door"'), parent.indexOf("elev.practice.speech.he.cta"));
    expect(door).toContain("--gradient-cta");
    // NEGATIVE CONTROL: the r1 shape (gradient on "Said it" only) is caught
    expect('style={b.result === "got"\n ? { background: "var(--gradient-cta)" }').toMatch(/b\.result === "got"\s*\?/);
    // The rating copy itself is gone from both dictionaries (no key left to render).
    for (const lang of ["en", "he"] as const) {
      for (const k of ["got", "almost", "missed"]) {
        expect(translate(lang, `elev.practice.speech.result.${k}`)).toBe(`elev.practice.speech.result.${k}`);
        expect(translate(lang, `prac.speech.result.${k}`)).toBe(`prac.speech.result.${k}`);
      }
      expect(translate(lang, "prac.speech.howDidItSound")).toBe("prac.speech.howDidItSound");
    }
    // NEGATIVE CONTROL: the pre-fix triad
    expect('b.tone === "mint" ? "var(--arbor-green-soft)" : b.tone === "yellow" ? "var(--arbor-yellow-soft)" : "var(--arbor-pink-soft)"').toMatch(/green-soft|yellow-soft|pink-soft/);
  });

  it("the ladder tabs are 44 px", () => {
    const ladder = parent.slice(parent.indexOf('role="tablist" aria-label={t("prac.speech.ladder.aria")}'), parent.indexOf("{t(l.labelKey)}"));
    expect(ladder).toContain("min-h-[44px]");
  });

  it("no target pressure: no repetition quota, no dose celebration", () => {
    expect(speech).not.toContain("prac.speech.dose.explainer");
    expect(speech).not.toContain("prac.speech.doseWin");
    expect(speech).not.toContain("speechDose(");
    for (const lang of ["en", "he"] as const) expect(translate(lang, "elev.practice.speech.littleOften")).not.toMatch(/\d/);
  });

  it("law 8: a Hebrew session never renders the English drill — an honest door to #/language instead", () => {
    // critic r2 (law 6): the drill is chosen by the UI language only — the AI
    // language never removes the English drill from an English-reading family.
    expect(speech).toContain('const speechHe = uiLang === "he";');
    expect(speech).not.toMatch(/speechHe = [^;]*aiLang/);
    // the Hebrew page sends the parent to L&C once (the door), not three times
    expect(parent).toContain("action={speechHe ? undefined : (");
    for (const lang of ["en", "he"] as const) expect(translate(lang, "prac.speech.sub")).not.toMatch(/Language & Communication|שפה ותקשורת/);
    expect(parent).toMatch(/\{speechHe \? \(\s*<SectionCard title=\{t\("elev\.practice\.speech\.he\.title"\)\}/);
    expect(parent).toContain('onClick={() => setActiveTab("language")}');
    expect(parent).toContain("{!speechHe && (");
    for (const k of ["elev.practice.speech.he.title", "elev.practice.speech.he.body", "elev.practice.speech.he.cta", "elev.practice.speech.almost"]) {
      expect(translate("he", k).replace(/\{\w+\}/g, "")).not.toMatch(/[A-Za-z]/);
    }
  });

  it("law 4: no raw hex or coloured shadow in the file", () => {
    expect(speech).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgba\(88,166,255/);
  });

  it("critic r2: the scoring row comes BEFORE the ladder (on the fold at 375)", () => {
    const row = parent.indexOf('data-testid="speech-turn-row"');
    const ladder = parent.indexOf('role="tablist" aria-label={t("prac.speech.ladder.aria")}');
    expect(row).toBeGreaterThan(-1);
    expect(ladder).toBeGreaterThan(row);
  });

  it("critic r2: a round has an end — a count + tomorrow's least-practised sound + the Sound Lab hand-over through the seam", () => {
    // ONE stamp wraps the scoring row and the end-of-round line, so the route
    // always carries exactly one move, in either state
    expect(parent).toMatch(/<div data-primary-move="complete-speech-round">\s*\{roundDone \? \(\s*<div data-testid="speech-round-done"/);
    // CARE-03: the round ends on the neutral turn, never on a "got" rating.
    expect(speech).toContain('else if (level !== "story") setRoundDone(true);');
    expect(speech).not.toContain('result === "got"');
    expect(parent).toContain('requestKidMode(parentDoorTarget("speech"))');
    expect(speech).toContain("appropriate.has(s.id) && s.id !== sound.id");
    for (const lang of ["en", "he"] as const) {
      for (const k of ["elev.practice.speech.roundDone", "elev.practice.speech.roundDone.one", "elev.practice.speech.roundDone.next", "elev.practice.speech.handover", "elev.practice.speech.anotherRound"]) {
        const v = translate(lang, k, { n: 6, sound: "x" });
        expect(v, `${lang} ${k}`).not.toBe(k);
        expect(v).not.toMatch(/%|score|streak|\bcorrect|ציון|רצף/i);
      }
    }
  });
});

describe("B-SHELL-NEW-1b · the door sentence can be kept as ONE journal moment", () => {
  // v10.1: the away ideas and their keep moved to Together › Play (PlayStudio.tsx).
  const studio = PLAY_STUDIO;
  it("v3 F-TOG-1: no since sentence, so no Keep on it; an away idea is still kept as ONE moment through the caller-owned save, 44 px", () => {
    // v3 F-TOG-1 re-pin: the since sentence and its Keep left Together's hero.
    // Together still saves through saveMoment and owns the failure inline (B-PARITY-06).
    for (const src of [studio, TOGETHER]) {
      expect(src).not.toContain('data-testid="together-since-keep"');
      expect(src).not.toContain("sinceText");
    }
    expect(studio).toContain("await saveMoment(moment, { callerShowsFailure: true, requireAcknowledgement: true, retryKey: `together-offscreen:${id}`, isCurrent })");
    expect(studio).toContain("if (!active.current || keptIds.current.has(id) || writing.current) return;");
    // the keep button sits in Play's preview (.companion-preview), whose stylesheet PlayStudio imports.
    expect(studio).toContain('import "../companion/companionExperience.css";');
    expect(studio).toContain('<div className="companion-preview"');
    expect(read("components/companion/companionExperience.css")).toContain(".companion-page button, .companion-preview button { min-block-size: var(--touch-min);");
    for (const lang of ["en", "he"] as const) {
      expect(translate(lang, "elev.practice.door.keep")).not.toBe("elev.practice.door.keep");
      expect(translate(lang, "elev.practice.door.kept")).not.toBe("elev.practice.door.kept");
    }
  });
});

describe("W2-SHELLPLAY r2 · #/feelings — the parent page is the co-play door (law 2)", () => {
  const parent = FEELINGS.slice(FEELINGS.indexOf("if (!kidMode) {"), FEELINGS.indexOf("<TrustSafetyBar"));
  const KID = /MascotSay|PlayButton|ChoiceTile|\{emotionTiles\}|elev\.kids\.|text-\[1\.35rem\]/;

  it("the parent branch carries no kid kit, no graded tiles and no kid-namespace copy", () => {
    expect(parent.length).toBeGreaterThan(500);
    expect(parent).not.toMatch(KID);
    // NEGATIVE CONTROL: the r1 parent branch (mascot + kid copy) is caught
    expect('<MascotSay mood="proud">{t("elev.kids.feelings.yes")}</MascotSay>').toMatch(KID);
  });

  it("ONE door: stamped open-world-door, the page's one gradient, opens Mood Mountain through the seam", () => {
    expect(parent).toContain('data-primary-move="open-world-door"');
    expect(parent).toContain('requestKidMode(parentDoorTarget("feelings"))');
    expect(countOf(parent, /--gradient-cta/g)).toBe(1);
    expect(countOf(FEELINGS, /--gradient-cta/g)).toBe(1);
    expect(contractFor("feelings")!.primaryMove).toBe("open-world-door");
    for (const lang of ["en", "he"] as const) {
      for (const k of ["elev.practice.feelings.door.title", "elev.practice.feelings.door.tip", "elev.practice.feelings.door.cta"]) {
        const v = translate(lang, k, { name: "Dylan" });
        expect(v).not.toBe(k);
        if (lang === "he") expect(v.replace("Dylan", "")).not.toMatch(/[A-Za-z]/);
      }
    }
  });

  it("the parent page uses the type scale, no orphan text-[…] sizes", () => {
    expect(parent).not.toMatch(/text-\[\d/);
  });
});

describe("W2-SHELLPLAY r2 · #/adventures — ONE door into Story Quest (B-PLAY-09, laws 2 + 7)", () => {
  const adv = stripComments(read("components/practice/AdventuresTab.tsx"));
  // B-KID-74: the parent door ends where the shared kid/parent body begins.
  const parent = adv.slice(adv.indexOf("const latest = [...data.adventures.items]"), adv.indexOf("const body = ("));
  const KID = /<ChoiceTile|<MascotSay|<Celebrate|<PlayButton|<PlayPanel|createAdventure|generateAdventure|play-radius/;

  it("the parent branch is one door: one module, one stamp, one gradient, through the seam", () => {
    expect(parent.length).toBeGreaterThan(500);
    expect(countOf(parent, MODULE)).toBe(1);
    expect(parent).toContain('data-primary-move="open-story-quest"');
    expect(countOf(adv, MOVE)).toBe(1);
    expect(countOf(adv, /--gradient-cta/g)).toBe(1);
    expect(parent).toContain('requestKidMode(parentDoorTarget("adventures"))');
    expect(contractFor("adventures")!.primaryMove).toBe("open-story-quest");
    expect(contractFor("adventures")!.moduleBudget).toBe(1);
  });

  it("law 2: no in-page scene, no kid kit and no model call path on the parent page", () => {
    expect(parent).not.toMatch(KID);
    // NEGATIVE CONTROL: the r1 parent page (generator + scene tiles) is caught
    expect('<PlayButton onClick={createAdventure}><ChoiceTile state="wrong" />').toMatch(KID);
  });

  it("law 1: the door line counts scenes, never right answers; the sub makes no 'never a test' claim", () => {
    expect(parent).not.toMatch(/\.correct|sessionCorrect/);
    for (const lang of ["en", "he"] as const) {
      expect(translate(lang, "prac.adventures.sub", { name: "Dylan" })).not.toMatch(/test|מבחן/i);
      for (const k of ["elev.practice.adventures.door.title", "elev.practice.adventures.door.last", "elev.practice.adventures.door.last.one", "elev.practice.adventures.door.pick", "elev.practice.adventures.door.cta"]) {
        const v = translate(lang, k, { name: "Dylan", title: "T", n: 3, world: "W" });
        expect(v).not.toBe(k);
        expect(v).not.toMatch(/correct|right answer|%|נכון/i);
      }
    }
  });

  it("law 8: a numeric range is ONE placeholder (two isolated numbers around a dash flip in RTL)", () => {
    const PAIR = /\{\w+\}\s*[–-]\s*\{\w+\}/;
    for (const dict of [doorsEn, doorsHe]) {
      for (const [k, v] of Object.entries(dict)) expect(v, k).not.toMatch(PAIR);
    }
    expect(translate("he", "elev.practice.adventures.ages", { range: "2–4" })).toContain("2–4");
    // NEGATIVE CONTROL: the r1 shape is caught
    expect("גילאי {from}–{to}").toMatch(PAIR);
  });
});
