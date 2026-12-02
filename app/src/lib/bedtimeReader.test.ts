import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { SURFACE_CONTRACTS } from "./surfaceContract";
import { TIMELINE_SOURCE_IDS } from "./signalTimeline";
import { en, he } from "./i18nElevation/celebrate";
import { translate } from "./i18n";
import { resolveHebrewSlash } from "./hebrewSlashGender";

/**
 * KID-10 — the bedtime reader failed its own job sentence.
 *
 * The contract for `bedtime-stories` says "…read aloud together", yet the
 * reader carried zero read-aloud controls while `#/stories` has had one per
 * beat since HeroScenePlayer shipped; and "Good night" was a bare `reset()`,
 * which is why the contract had to declare `threadWrite: "none"` — the one
 * surface whose whole point is a shared ritual left no trace of it.
 */

const SRC = path.resolve(__dirname, "..");
const READER = path.join(SRC, "components", "tabs", "BedtimeStoriesTab.tsx");
const src = fs.readFileSync(READER, "utf8");

/** The pre-fix page block and done button, verbatim — the negative controls. */
const PRE_FIX_PAGE_END = `              {currentPage}\n            </p>\n          </motion.div>`;
const PRE_FIX_DONE = `onClick={reset}\n              className="inline-flex items-center gap-1.5 text-[13px] font-bold rounded-xl px-4 py-2.5 min-h-[44px] transition"`;

describe("KID-10 · negative control", () => {
  it("the pre-fix page block has no speak control and the pre-fix Good night only resets", () => {
    expect(/SpeakButton/.test(PRE_FIX_PAGE_END)).toBe(false);
    expect(/onClick=\{reset\}/.test(PRE_FIX_DONE)).toBe(true);
    // …and both fixtures are the shapes this file must no longer contain.
    expect(src.includes(PRE_FIX_PAGE_END)).toBe(false);
  });
});

describe("KID-10 · read aloud, per page", () => {
  it("mounts the shared SpeakButton — not a new voice control", () => {
    expect(src).toContain('import { SpeakButton } from "../ui/SpeakButton";');
    const mounts = src.match(/<SpeakButton\b/g) ?? [];
    expect(mounts).toHaveLength(1); // one per rendered page, inside the paged block
  });

  it("the control reads the CURRENT page, in the story's language, at the 44 px floor", () => {
    expect(src).toMatch(/<SpeakButton text=\{currentPage\} lang=\{aiLang\} size="md" className="touch-target" \/>/);
  });

  it("it sits inside the paged AnimatePresence block, so it follows the page", () => {
    const pageBlock = src.slice(src.indexOf('data-testid="bedtime-story-page"'), src.indexOf('{/* Navigation */}'));
    expect(pageBlock).toContain("<SpeakButton");
    expect(pageBlock).toContain('data-testid="bedtime-page-speak"');
  });
});

describe("KID-10 · Good night leaves one line", () => {
  it("the done button calls goodNight, not a bare reset", () => {
    expect(src).toMatch(/onClick=\{goodNight\}/);
    const doneBlock = src.slice(src.indexOf('data-testid="bedtime-story-done"') - 600, src.indexOf('data-testid="bedtime-story-done"'));
    expect(doneBlock).not.toMatch(/onClick=\{reset\}/);
  });

  it("goodNight writes through the existing addMoment seam and still resets", () => {
    // B-STATUS-01: deleteLog joins for the receipt's Undo (removes the kept moment).
    expect(src).toContain("const { childProfile, behaviorLogs, addMoment, openPaywall, deleteLog } = useArbor();");
    expect(src).toMatch(/const written = await addMoment\(line\);/);
    expect(src).toMatch(/const goodNight = async \(\) => \{[\s\S]*?if \(written\) \{[\s\S]*?reset\(\);\s*\}\s*\};/);
  });

  it("the written line carries the story title when there is one, via keys (law 7)", () => {
    expect(src).toContain('t("elev.bedtime.goodnight.moment.titled")');
    expect(src).toContain('t("elev.bedtime.goodnight.moment")');
    for (const key of [
      "elev.bedtime.goodnight.moment",
      "elev.bedtime.goodnight.moment.titled",
      "elev.bedtime.goodnight.saved",
    ]) {
      expect(en[key], `${key} missing in EN`).toBeTruthy();
      expect(he[key], `${key} missing in HE`).toBeTruthy();
      expect(he[key]).toMatch(/[֐-׿]/);
    }
    expect(en["elev.bedtime.goodnight.moment.titled"]).toContain("{title}");
    expect(he["elev.bedtime.goodnight.moment.titled"]).toContain("{title}");
  });

  it("generate-and-discard is unchanged — the story itself is still never persisted", () => {
    // The only write is the parent's own line; no story store, no upsert of
    // pages/title/summary anywhere in this file.
    expect(src).not.toMatch(/upsert\(/);
    expect(src).not.toMatch(/localStorage\.setItem/);
  });
});

describe("KID-10 · the contract now matches the behaviour", () => {
  const bedtime = SURFACE_CONTRACTS.find((c) => c.route === "bedtime-stories");

  it("declares a REAL ingest source, not 'none'", () => {
    expect(bedtime).toBeTruthy();
    expect(bedtime!.threadWrite).toBe("behaviorLogs");
    expect(TIMELINE_SOURCE_IDS).toContain(bedtime!.threadWrite as never);
  });

  it("the job sentence the fix answers is still the declared job", () => {
    expect(bedtime!.job.toLowerCase()).toContain("read aloud together");
  });
});

describe("KID-10 · residue: no cover was added", () => {
  it("WorldScene is NOT mounted here — it spends an image generation per open", () => {
    // WorldScene calls api.generateScene whenever a hero avatar exists, and its
    // prompt is hardcoded to "bright, bold kids' comic-book illustration" —
    // a kid register on a parent bedtime surface (law 2) and a cost per night
    // on a generate-and-discard route. Filed rather than forced.
    expect(src).not.toContain("WorldScene");
  });
});

describe("B-PLAY-13 · the prefill tells the truth about today", () => {
  const t = (k: string) => (k === "beh.type.sensory" ? "עומס חושי" : k);
  const now = new Date();
  const at = (minsAgo: number) => new Date(now.getTime() - minsAgo * 60_000).toISOString();

  it("a moment prefills exactly its own words — no 'Moment —' prefix", async () => {
    const { bedtimePrefill } = await import("./bedtimeStories");
    const lines = bedtimePrefill([{ id: "a", timestamp: at(0), behaviorType: "Moment", trigger: "she said butterfly" }], now, t);
    expect(lines).toEqual([{ id: "a", description: "she said butterfly" }]);
  });

  it("at most one incident joins, by its localized label; three lines at most", async () => {
    const { bedtimePrefill } = await import("./bedtimeStories");
    const logs = [
      { id: "i1", timestamp: at(0), behaviorType: "Sensory Overload", trigger: "loud mall" },
      { id: "i2", timestamp: at(0), behaviorType: "Sibling Conflict", trigger: "toy" },
      { id: "m1", timestamp: at(0), behaviorType: "Moment", trigger: "one" },
      { id: "m2", timestamp: at(0), behaviorType: "Moment", trigger: "two" },
      { id: "m3", timestamp: at(0), behaviorType: "Moment", trigger: "three" },
    ];
    const lines = bedtimePrefill(logs, now, t);
    expect(lines.map((l) => l.description)).toEqual(["עומס חושי — loud mall", "one", "two"]);
    expect(lines.some((l) => /Sensory Overload|Sibling/.test(l.description))).toBe(false);
  });

  it("the page reads its prefill from the helper — no UTC day slice, no type join", () => {
    expect(src).toContain("bedtimePrefillLatest(behaviorLogs, new Date(), t)");
    expect(src).not.toMatch(/toISOString\(\)\.slice\(0,\s*10\)/);
    expect(src).not.toMatch(/\[l\.behaviorType, l\.trigger\]/);
  });

  it("chrome follows uiLang; the story request and read-aloud keep aiLang", () => {
    expect(src).toMatch(/const he = uiLang === "he";/);
    expect(src).not.toMatch(/const he = aiLang === "he"/);
    expect(src).toMatch(/language: aiLang,/);
  });
});

/**
 * B-PLAY-14 — Tonight gets a "From today" mode. The bedtime body is ONE
 * component (BedtimeStoryBody) rendered by both #/bedtime-stories and the
 * Stories Tonight cover; the evening doors land on Stories with "From today";
 * goodnight answers can be kept; a failed generation is said inline + Retry.
 */
describe("B-PLAY-14 · the shared bedtime body", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(SRC, ...p), "utf8");
  const fromToday = read("components", "stories", "TonightFromToday.tsx");
  const stories = read("components", "tabs", "HeroJourneyTab.tsx");
  const lifecycle = read("components", "overview", "LifecycleMomentCard.tsx");
  const cue = read("components", "coach", "RhythmCue.tsx");

  it("#/bedtime-stories renders the shared body; the Stories cover embeds the same one", () => {
    expect(src).toMatch(/export default function BedtimeStoriesTab\(\) \{\s*return <BedtimeStoryBody \/>;\s*\}/);
    expect(src).toContain("export function BedtimeStoryBody({ embedded = false }");
    expect(fromToday).toContain('import { BedtimeStoryBody } from "../tabs/BedtimeStoriesTab";');
    expect(fromToday).toContain("<BedtimeStoryBody embedded />");
    // embedded drops the page header and the route stamps — the stories budget is unchanged
    expect(src).toContain('data-module={embedded ? undefined : "bedtime-day-events"}');
    expect(src).toContain('data-primary-move={embedded ? undefined : "generate-bedtime-story"}');
    const storiesContract = SURFACE_CONTRACTS.find((c) => c.route === "stories");
    // H19 (Arbor 2.0 R2): +1 for the Together frame (Tonight first) on #/stories.
    expect(storiesContract?.moduleBudget).toBe(4);
    expect(storiesContract?.primaryMove).toBe("read-tonights-story");
  });

  it("the Tonight cover carries the two-option switch and opens on the requested mode", () => {
    const cover = stories.slice(stories.indexOf('<section data-module="stories-tonight">'), stories.indexOf("RUN-08 — the counts"));
    // V77: the switch sits in the header band, where the board draws it (FrameHead's
    // switcher slot, above the figure); the cover no longer carries it (negative control).
    const sw = stories.slice(stories.indexOf("const tonightSwitch = ("), stories.indexOf("const storiesChain = ("));
    expect(cover).not.toContain('data-testid="stories-tonight-mode"');
    expect(stories).toContain('switcher={composition === "desk" ? tonightSwitch : undefined}');
    // …and on a phone it opens the stage card, as N-Stories-M draws it (rendered once per composition).
    expect(cover).toContain('{composition === "phone" && <div className={phoneShort ? "mb-1.5" : "mb-3"}>{tonightSwitch}</div>}');
    expect(sw).toContain('data-testid="stories-tonight-mode"');
    expect(sw).toContain('aria-pressed={tonightMode === m}');
    expect(sw).toContain('t("elev.stories.tonight.mode.today")');
    expect(sw).toContain('t("elev.stories.tonight.mode.hero")');
    expect(sw).toContain('if (m === "today") scrollToSection("own")');
    // V77: "From today" is its own section (A story of your own, drawn once); the
    // switch takes you there, so the cover no longer swaps in the bedtime body.
    expect(cover).not.toContain("<TonightFromToday />");
    const own = stories.slice(stories.indexOf('<RouteSection id="own"'), stories.indexOf('<RouteSection id="family"'));
    expect(own).toContain("<TonightFromToday />");
    expect((stories.match(/<TonightFromToday \/>/g) ?? []).length).toBe(1);
    // An evening entry asking for "today" lands on that section.
    expect(stories).toContain('if (tonightMode !== "today") return;');
    // the hero cover is still the default; V77: its primary move is the header
    // band's action (FrameHead `action={readTonight}`), drawn before the cover.
    const move = stories.slice(stories.indexOf("const readTonight = ("), stories.indexOf("const tonightTitle"));
    expect(move).toContain('data-primary-move="read-tonights-story"');
    expect((stories.match(/data-primary-move="read-tonights-story"/g) ?? []).length).toBe(1);
    expect(stories).toContain("action={readTonight}");
    expect(stories.indexOf("action={readTonight}")).toBeLessThan(stories.indexOf('<section data-module="stories-tonight">'));
    // NEGATIVE CONTROL: the cover itself no longer carries the move
    expect(cover).not.toContain('data-primary-move="read-tonights-story"');
    expect(cover).not.toContain("readTonight");
    expect(stories).toContain('useState<TonightMode>(() => consumeTonightMode() ?? "hero")');
  });

  it("the evening doors re-point to Stories with 'From today' (the route itself stays live)", () => {
    expect(lifecycle).not.toMatch(/go\("bedtime-stories"\)|setActiveTab\("bedtime-stories"\)/);
    expect((lifecycle.match(/requestTonightMode\("today"\)/g) ?? []).length).toBe(2);
    expect(cue).toContain("if (visible.tonightMode) requestTonightMode(visible.tonightMode);");
    expect(SURFACE_CONTRACTS.some((c) => c.route === "bedtime-stories")).toBe(true);
  });

  it("the mode request is one-shot", async () => {
    const { requestTonightMode, consumeTonightMode } = await import("./tonightMode");
    expect(consumeTonightMode()).toBeNull();
    requestTonightMode("today");
    expect(consumeTonightMode()).toBe("today");
    expect(consumeTonightMode()).toBeNull();
  });

  it("'Keep what {name} said' writes ONE parent moment per answer through addMoment", () => {
    const keep = src.slice(src.indexOf("const keepAnswer"), src.indexOf("const keepAnswer") + 500);
    expect(keep).toContain("if (!answer || kept[i]) return;");
    expect(keep).toContain('t("elev.bedtime.keep.line", { question, name, answer })');
    expect(keep).toContain("resolveHebrewSlash(keptLine, childProfile.gender)");
    expect(src).toContain('t("elev.bedtime.keep.label", { name })');
    expect(src).toContain('data-testid="bedtime-answer-keep"');
    // the input and the Keep button meet the 44 px floor
    expect((src.match(/min-h-11/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it("Hebrew bedtime lines take the child's gender and drop the calques; English stays", () => {
    expect(translate("en", "elev.bedtime.subtitle.today")).toBe("A personalised story born from today — read together at bedtime");
    expect(translate("en", "elev.bedtime.privacy")).toBe("Stories are created and shown only — never saved or used for training. Your child's day belongs to you.");
    expect(translate("en", "elev.bedtime.generating")).toBe("Creating story…");
    expect(translate("he", "elev.bedtime.subtitle.today")).toBe("סיפור מהיום שלכם — לקריאה משותפת לפני השינה.");
    expect(translate("he", "elev.bedtime.subtitle.recent")).toBe("סיפור מהרגעים האחרונים שלכם — לקריאה משותפת לפני השינה.");
    expect(translate("en", "elev.bedtime.subtitle.recent")).toBe("A personalised story from your family's last moments — read together at bedtime");
    expect(translate("he", "elev.bedtime.subtitle.today")).not.toMatch(/נולד|מותאם/);
    expect(translate("he", "elev.bedtime.subtitle.recent")).not.toMatch(/נולד|מותאם/);
    expect(translate("he", "elev.bedtime.generating")).toBe("הסיפור נכתב…");
    const girl = resolveHebrewSlash(translate("he", "elev.bedtime.keep.line", { question: "מה היה כיף?", name: "נועה", answer: "הכדור" }), "girl");
    const boy = resolveHebrewSlash(translate("he", "elev.bedtime.keep.line", { question: "מה היה כיף?", name: "נועם", answer: "הכדור" }), "boy");
    expect(girl).toBe("מה היה כיף? נועה אמרה: הכדור");
    expect(boy).toBe("מה היה כיף? נועם אמר: הכדור");
    expect(girl).not.toMatch(/[א-ת]\/[א-ת]|תה:/);
    expect(resolveHebrewSlash(translate("he", "elev.bedtime.keep.label", { name: "נועה" }), "girl")).toBe("לשמור את מה שנועה אמרה");
  });

  it("a failed generation is said inline with Retry (useAsyncAction), not a lone toast", () => {
    expect(src).toMatch(/useAsyncAction\(\s*"bedtime_generate"/);
    expect(src).toContain('data-testid="bedtime-generate-error"');
    expect(src).toContain('data-testid="bedtime-generate-retry"');
    expect(src).not.toContain('"Could not generate the story"');
    // the escalation 409 still opens the calm wall, never the error line
    expect(src).toMatch(/setEscalated\(true\);\s*return null;/);
  });

  it("every new string exists in EN and HE", () => {
    for (const key of [
      "elev.bedtime.keep.label", "elev.bedtime.keep.cta", "elev.bedtime.keep.done", "elev.bedtime.keep.line",
      "elev.bedtime.generate.failed", "elev.stories.tonight.mode.label", "elev.stories.tonight.mode.today", "elev.stories.tonight.mode.hero",
    ]) {
      expect(en[key], `${key} EN`).toBeTruthy();
      expect(he[key], `${key} HE`).toMatch(/[֐-׿]/);
    }
    for (const lang of [en, he]) {
      expect(lang["elev.bedtime.keep.label"]).toContain("{name}");
      expect(lang["elev.bedtime.keep.line"]).toMatch(/\{question\}[\s\S]*\{answer\}/);
    }
  });
});

/**
 * W2-SHELLPLAY critic r1 — the bedtime page: the reader header keyed in both
 * languages, an empty day falls back to the latest day's moments (labelled)
 * so the CTA is live on arrival, the ONE --gradient-cta with on-accent ink,
 * the kit PageHeader (no header card) and a reading measure.
 */
describe("W2-SHELLPLAY r1 · bedtime-stories", () => {
  const t = (k: string) => k;
  const now = new Date(2026, 9, 5, 18, 0);
  const daysAgo = (d: number, h = 17) => new Date(2026, 9, 5 - d, h, 30).toISOString();

  it("the reader header is keyed: no English possessive in Hebrew, no double space", () => {
    expect(src).not.toMatch(/'s ·  סיפור לילה/);
    expect(src).toContain('t("elev.bedtime.reader.header", { name, n: pageIndex + 1, total: pages.length })');
    expect(en["elev.bedtime.reader.header"]).toBe("{name}'s bedtime story · {n} of {total}");
    expect(he["elev.bedtime.reader.header"]).toBe("סיפור הלילה של {name} · {n} מתוך {total}");
    expect(he["elev.bedtime.reader.header"].replace(/\{\w+\}/g, "ש")).not.toMatch(/'s|[A-Za-z]|  /);
  });

  it("today's moments win; an empty today falls back to yesterday's, labelled", async () => {
    const { bedtimePrefillLatest } = await import("./bedtimeStories");
    const today = bedtimePrefillLatest([{ id: "t", timestamp: daysAgo(0, 9), behaviorType: "Moment", trigger: "sang the bath song" }], now, t);
    expect(today.from).toBe("today");
    expect(today.lines.map((l) => l.description)).toEqual(["sang the bath song"]);
    const y = bedtimePrefillLatest([
      { id: "y1", timestamp: daysAgo(1), behaviorType: "Moment", trigger: "waited for the slide" },
      { id: "old", timestamp: daysAgo(4), behaviorType: "Moment", trigger: "older" },
    ], now, t);
    expect(y.from).toBe("yesterday");
    expect(y.lines.map((l) => l.description)).toEqual(["waited for the slide"]);
    const earlier = bedtimePrefillLatest([{ id: "o", timestamp: daysAgo(3), behaviorType: "Moment", trigger: "older one" }], now, t);
    expect(earlier.from).toBe("earlier");
    expect(bedtimePrefillLatest([], now, t)).toEqual({ lines: [], from: null, day: null });
    for (const lang of [en, he]) {
      expect(lang["elev.bedtime.prefill.yesterday"]).toBeTruthy();
      expect(lang["elev.bedtime.prefill.day"]).toContain("{day}");
    }
  });

  it("logs that hydrate after mount still seed the form until the parent types", () => {
    expect(src).toMatch(/useEffect\(\(\) => \{\s*if \(typedRef\.current \|\| !prefillKey\) return;/);
    expect(src).toContain('data-testid="bedtime-prefill-from"');
  });

  it("the CTA is the ONE --gradient-cta with on-accent ink; disabled is a settled fill, not opacity", () => {
    const cta = src.slice(src.indexOf('data-primary-move={embedded ? undefined : "generate-bedtime-story"}'), src.indexOf('data-testid="bedtime-generate-btn"'));
    expect(cta).toContain('{ background: "var(--gradient-cta)", color: "var(--arbor-on-accent)" }');
    expect(cta).toContain('{ background: "var(--arbor-paper-deep)", color: "var(--arbor-muted)"');
    expect(cta).not.toMatch(/disabled:opacity-50|text-white|var\(--arbor-green-ink\) 100%/);
  });

  it("the header is the kit PageHeader (no card) and the page holds a reading measure", () => {
    expect(src).toMatch(/\{!embedded && \(\s*<PageHeader/);
    expect(src).not.toContain("Tell Arbor what happened today, and Arbor will create");
    expect(src).toContain('embedded ? "space-y-5" : "space-y-5 max-w-[40rem]"');
  });
});

describe("B-SHELL-NEW-1f · the From-today quote well", () => {
  it("quotes the newest prefilled moment in the editorial face, with the time it was noted", () => {
    const well = src.slice(src.indexOf('data-testid="bedtime-quote-well"'), src.indexOf("</figure>", src.indexOf('data-testid="bedtime-quote-well"')));
    expect(well).toContain('fontFamily: "var(--font-editorial)"');
    expect(well).toContain('background: "var(--arbor-peach-soft)"');
    expect(well).toContain('t("elev.loop.ms.quoted", { text: quote.text })');
    expect(well).not.toMatch(/[\u201C\u201D]/);
    expect(src).toContain("const log = behaviorLogs.find((l) => l.id === first.id);");
    // it sits before the editable rows, and no new module or gradient arrives with it
    expect(src.indexOf('data-testid="bedtime-quote-well"')).toBeLessThan(src.indexOf('data-testid="bedtime-events-list"'));
    expect(well).not.toMatch(/data-module|--gradient-cta/);
  });
  it("an empty record asks an open question instead of showing a wall; keys in both locales", () => {
    expect(src).toContain('t("elev.bedtime.quote.empty", { name })');
    for (const k of ["elev.bedtime.quote.today", "elev.bedtime.quote.earlier", "elev.bedtime.quote.empty"]) {
      expect(en[k], k).toBeTruthy();
      expect(he[k], k).toMatch(/[֐-׿]/);
    }
    expect(en["elev.bedtime.quote.today"]).toContain("{time}");
  });
});

describe("W2-SHELLPLAY r2 · bedtime tells the truth about which day it is, and says the moment once", () => {
  const TODAY = /\btoday\b|\u05d4\u05d9\u05d5\u05dd/i;
  it("no today/\u05d4\u05d9\u05d5\u05dd string renders on the yesterday path (eyebrow, caption, subtitle)", () => {
    for (const lang of [en, he]) {
      for (const k of ["elev.bedtime.eyebrow.yesterday", "elev.bedtime.eyebrow.day", "elev.bedtime.quote.yesterday", "elev.bedtime.quote.earlier", "elev.bedtime.subtitle.recent"]) {
        expect(lang[k], k).toBeTruthy();
        expect(lang[k], k).not.toMatch(TODAY);
      }
    }
    // the eyebrow switches on the path; the separate "From yesterday" line is gone
    expect(src).toContain('prefillFrom === "yesterday"\n                ? t("elev.bedtime.eyebrow.yesterday", { name })');
    expect(src).not.toContain('t("elev.bedtime.prefill.yesterday")');
    expect(src).toContain('prefillFrom && prefillFrom !== "today"\n            ? t("elev.bedtime.subtitle.recent")');
    // NEGATIVE CONTROL: the r2 shipped eyebrow on the yesterday path said today
    expect("What happened today with Dylan?").toMatch(TODAY);
  });

  it("the quote well is the first seed: its row is not rendered twice, 'Change' opens it as a textarea", () => {
    expect(src).toContain("(quote && !quoteEditing && idx === 0 && evt.id === `log-${prefill.lines[0]?.id}`) ? null : (");
    expect(src).toContain('data-testid="bedtime-quote-change"');
    expect(src).toContain("min-h-11");
    // SHIP-FIX r3 (44 px floor): "Change" was 42x44 EN / 32x44 HE — the width
    // floor too, with -ms-2 so the visual start edge stays on the caption's
    const change = src.slice(src.indexOf('data-testid="bedtime-quote-change"'), src.indexOf("</button>", src.indexOf('data-testid="bedtime-quote-change"')));
    expect(change).toContain('className="mt-1 -ms-2 inline-flex min-h-11 min-w-11 items-center justify-center px-2 t-xs font-bold"');
    // NEGATIVE CONTROL: the r3 class had no width floor
    expect('className="mt-1 inline-flex min-h-11 items-center t-xs font-bold"').not.toContain("min-w-11");
  });

  it("the well keeps the card's 16 px rhythm (no m-0 reset of the space-y end margin)", () => {
    expect(src).toContain('data-testid="bedtime-quote-well" className="mx-0 mt-0 rounded-[14px] p-4"');
    expect(src).not.toContain('data-testid="bedtime-quote-well" className="m-0');
  });
});
