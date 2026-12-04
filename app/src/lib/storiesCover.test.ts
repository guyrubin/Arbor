/**
 * storiesCover.test.ts — §3f rows 3–4: #/stories opens on ONE story.
 *
 * Measured on the parent door: the first story card rendered at 1,151 px. Above
 * it sat a comic hero banner (a "0 stories done" chip and six virtue counters
 * all reading 0 on day 0 — RUN-08's zero wall), a mascot speech bubble written
 * in the child's voice on a PARENT surface (law 2), a Hero Comics tile that
 * duplicates the hub's own pill and a Family Formation tile that duplicates the
 * Learn hub's, then a filter row. An evening surface that makes you scroll past
 * four things before it offers a story has not done its job — and its contract
 * says so: primaryMove "read-tonights-story", moduleBudget 3.
 *
 * The pick itself is NOT new. `chooseTonightsStory()` was built for the kid home
 * (02e04b42) and is reused verbatim, with the same local day key and the same
 * per-child seed, so the kid banner and the parent cover always name the same
 * story on the same day.
 *
 * Source-order and source-shape are proxies for the rendered "cover top < 700 px
 * at 390"; the pixel measurement stays the orchestrator's (no jsdom here).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contractFor } from "./surfaceContract";
import { translate } from "./i18n";
import { chooseTonightsStory } from "../components/kidmode/tonightsStory";
import { HERO_STORIES } from "./heroJourneys";
import { STORY_BUILDS_SHORT } from "./storyBuildsShort";
import { latestNotedMoment } from "./bedtimeStories";
import { MOMENT_BEHAVIOR_TYPE } from "../content/behaviorTaxonomy";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8").replace(/\r\n/g, "\n");
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

const HERO = stripComments(read("components/tabs/HeroJourneyTab.tsx"));
// KS3-I A8: the kid side's Tonight pick lives in the offline warm-up (moved from the kid dashboard).
const KID_HOME = stripComments(read("components/kidmode/useKidOfflineWarmup.ts"));

/** The player view — everything from the beat renderer down. */
function playerView(src: string): string {
  const at = src.indexOf("const playerBody = (immersiveMode: boolean)");
  expect(at, "the player view was not found").toBeGreaterThan(-1);
  return src.slice(at);
}

/**
 * The parent arm of the kidMode ternary. v10.1 recomposed it as one DsRoot
 * (Guide → ChainStrip → Route of three RouteSections); the anchor is the
 * DsRoot open tag that follows the kid branch.
 */
const PARENT_ARM = '    ) : (\n      <DsRoot composition={composition} className="ds-mychild stories-v10" data-testid="stories-screen"';

/** The parent branch of the catalogue view: everything after the kid ternary. */
function parentBranch(src: string): string {
  const at = src.indexOf(PARENT_ARM);
  expect(at, "the parent branch of the #/stories catalogue was not found").toBeGreaterThan(-1);
  return src.slice(at, src.indexOf("const playerBody = (immersiveMode: boolean)"));
}

/** The kid branch: from the kidMode ternary's true arm to the parent arm. */
function kidBranch(src: string): string {
  const from = src.indexOf("    return kidMode ? (");
  const to = src.indexOf(PARENT_ARM);
  expect(from).toBeGreaterThan(-1);
  expect(to).toBeGreaterThan(from);
  return src.slice(from, to);
}

/**
 * V77 (N-Stories-D): the page's ONE move, defined once as `readTonight` and
 * passed as the header band's FrameHead `action` — the band's hero is
 * tonight's story itself.
 */
function readTonightMove(src: string): string {
  const at = src.indexOf("const readTonight = (");
  const end = src.indexOf("const tonightTitle", at);
  expect(at, "the readTonight move was not found").toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(at);
  return src.slice(at, end);
}

/** The header band's FrameHead element (open tag through its self-close). */
function bandHead(parent: string): string {
  const at = parent.indexOf("<FrameHead");
  expect(at, "the header band's FrameHead was not found").toBeGreaterThan(-1);
  const end = parent.indexOf('{composition === "desk" && storiesChain}', at);
  expect(end).toBeGreaterThan(at);
  return parent.slice(at, end);
}

describe("§3f row 3 — the parent door leads with tonight's cover", () => {
  const parent = parentBranch(HERO);

  it("the scanner reads a real corpus", () => {
    expect(HERO.length).toBeGreaterThan(20000);
    expect(parent.length).toBeGreaterThan(2000);
  });

  it("reuses the kid home's tonightsStory helper — same day key, same seed (B-PLAY-16: + the same family inputs)", () => {
    expect(HERO).toContain('import { pickTonightsStory, TONIGHT_AIM_REASON_KEY } from "../kidmode/tonightsStory";');
    expect(HERO).toMatch(/pickTonightsStory\(dayKey\(new Date\(\)\), childProfile\.id, \{/);
    // The kid home seeds it the same way, so both surfaces name one story.
    expect(KID_HOME).toContain("const today = dayKey(new Date());");
    expect(KID_HOME).toMatch(/chooseTonightsStory\(today, childProfile\.id, \{/);
  });

  it("stamps ONE dominant cover as the first module, carrying the declared move", () => {
    const contract = contractFor("stories")!;
    expect(contract.primaryMove).toBe("read-tonights-story");
    const tonight = parent.indexOf('data-module="stories-tonight"');
    const catalogue = parent.indexOf('data-module="stories-catalogue"');
    expect(tonight).toBeGreaterThan(-1);
    expect(tonight).toBeLessThan(catalogue);
    // B-PLAY-12: the "Your library" module moved to the Comics shelf (every
    // run read is a comic or a text book there — lib/storyShelf).
    expect(parent).not.toContain('data-module="stories-library"');
    // V77: the declared move is defined once (readTonight) and is the header
    // band's action — reachable before the cover, never below the shelf.
    expect(readTonightMove(HERO)).toContain('data-primary-move="read-tonights-story"');
    expect(bandHead(parent)).toContain("action={readTonight}");
    expect((HERO.match(/\breadTonight\b/g) || []).length).toBe(2); // defined once, used once
    const action = parent.indexOf("action={readTonight}");
    expect(action).toBeGreaterThan(parent.indexOf("<FrameHead"));
    expect(action).toBeLessThan(tonight);
    expect(action).toBeLessThan(catalogue);
    // NEGATIVE CONTROL: the cover module no longer carries the move (it moved to the band)
    const cover = parent.slice(tonight, parent.indexOf("</section>", tonight));
    expect(cover).not.toContain("data-primary-move");
    expect(cover).not.toContain("readTonight");
  });

  it("stays inside the declared module budget, with exactly one primary move", () => {
    const modules = (HERO.match(/\bdata-module=/g) || []).length;
    const demoted = (HERO.match(/\bdata-module-demoted\b/g) || []).length;
    const moves = (HERO.match(/\bdata-primary-move=/g) || []).length;
    expect(modules - demoted).toBeLessThanOrEqual(contractFor("stories")!.moduleBudget);
    expect(modules - demoted).toBeLessThanOrEqual(3);
    expect(moves).toBe(1);
  });

  it("the cover is the FIRST thing under the page header — nothing above it", () => {
    // V77: the page header is the shared header band's FrameHead (the h1); the
    // kit PageHeader is gone from the parent branch (negative control).
    expect(parent).not.toContain("<PageHeader");
    const header = parent.indexOf("<FrameHead");
    const tonight = parent.indexOf('data-module="stories-tonight"');
    const between = parent.slice(header, parent.indexOf('<section data-module="stories-tonight"'));
    expect(header).toBeGreaterThan(-1);
    expect(between).not.toContain("<section");
    expect(between).not.toContain("ArborMascot");
  });

  it("the mascot bubble and the duplicate doors are gone from the parent branch", () => {
    expect(parent).not.toContain("ArborMascot");
    expect(parent).not.toContain('kidNav("comics")');
    expect(parent).not.toContain('kidNav("family")');
    // …and the whole file no longer carries the in-hub tile pair at all.
    expect(HERO).not.toContain('kidNav("comics")');
  });

  it("RUN-08 — no zero wall: the counts line renders only when there is something to count", () => {
    expect(parent).toMatch(/\{runs\.length > 0 && \(\s*<p[^>]*>\s*\{t\(runs\.length === 1 \? "elev\.stories\.counts\.stories\.one" : "elev\.stories\.counts\.stories", \{ n: runs\.length \}\)\}/);
  });

  it("KID-29 residue — the kid library carries no tally (B-KID-85: the crest banner went with the catalogue)", () => {
    const kid = kidBranch(HERO);
    expect(kid).toContain("<KidLibrary");
    expect(kid).not.toContain("stories done");
    expect(kid).not.toContain("סיפורים הושלמו");
    expect(kid).not.toContain("METRIC_IDS.map");
    expect(kid).not.toContain("METRIC_EMOJI[m]");
  });

  it("NEGATIVE CONTROL: the pre-fix banner (unguarded zero chip + six counters) is what the rules reject", () => {
    const preFix = `
      <span>{he ? \`\${runs.length} סיפורים הושלמו\` : \`\${runs.length} stories done\`}</span>
      {METRIC_IDS.map((m) => (<span key={m}><b>{totalMetrics[m]}</b></span>))}`;
    expect(preFix).toContain("stories done");
    expect(preFix).toContain("METRIC_IDS.map");
    expect(preFix).not.toMatch(/runs\.length > 0/);
  });
});

describe("§3f row 4 — the reader's own controls clear the touch floor", () => {
  it("'All journeys' and 'Immersive' are 44 px and keyed", () => {
    const player = playerView(HERO);
    const back = player.indexOf('t("elev.stories.reader.back")');
    const imm = player.indexOf('t("elev.stories.reader.immersive")');
    expect(back).toBeGreaterThan(-1);
    expect(imm).toBeGreaterThan(-1);
    // Both buttons carry the explicit floor (they measured 20 px and 16 px).
    // Split rather than regex-match the open tag: an arrow function's `=>`
    // in an attribute makes "the first > ends the tag" wrong, and the
    // lookbehind that fixes that is easy to get subtly wrong. The first 400
    // characters after each `<button` cover its whole attribute list.
    const buttons = player.split("<button").slice(1).map((chunk) => chunk.slice(0, 400));
    const backBtn = buttons.find((b) => b.includes("exitJourney"));
    const immBtn = buttons.find((b) => b.includes("immersiveTriggerRef"));
    expect(backBtn, "the exit button was not found").toBeTruthy();
    expect(immBtn, "the immersive button was not found").toBeTruthy();
    expect(backBtn!).toContain("min-h-[44px]");
    expect(immBtn!).toContain("min-h-[44px]");
  });

  it("NEGATIVE CONTROL: the pre-fix buttons carried no minimum height", () => {
    const preFix = '<button onClick={exitJourney} className="flex items-center gap-1.5 text-sm font-bold">';
    expect(preFix).not.toContain("min-h-[44px]");
  });

  it("the exit chevron mirrors under RTL (CR-13 class of defect)", () => {
    const player = playerView(HERO);
    expect(player).toMatch(/name="arrow_back"[\s\S]{0,120}scaleX\(-1\)/);
  });
});

describe("chooseTonightsStory — one story per local day, stable and rotating", () => {
  it("is deterministic for a given day and child", () => {
    const a = chooseTonightsStory("2026-09-07", "child-1");
    expect(chooseTonightsStory("2026-09-07", "child-1")).toBe(a);
    expect(HERO_STORIES.some((s) => s.id === a)).toBe(true);
  });

  it("rotates across days and differs between children", () => {
    const days = ["2026-09-05", "2026-09-06", "2026-09-07", "2026-09-08", "2026-09-09"];
    const picks = new Set(days.map((d) => chooseTonightsStory(d, "child-1")));
    expect(picks.size).toBeGreaterThan(1);
    const sameDayTwoKids = new Set(["child-1", "child-2", "child-3"].map((c) => chooseTonightsStory("2026-09-07", c)));
    expect(sameDayTwoKids.size).toBeGreaterThan(1);
  });
});

describe("B-PLAY-11 — Tonight cover: no virtue tallies, insight first, catalogue behind 'More stories'", () => {
  const parent = parentBranch(HERO);

  it("no METRIC_LABELS / virtue tally renders on the parent branch (law 1); the shared-reading count stays", () => {
    expect(parent).not.toContain("METRIC_LABELS");
    expect(parent).not.toContain("METRIC_EMOJI");
    expect(parent).not.toContain("totalMetrics");
    // W2-SHELLPLAY r2: plural-keyed ("1 story read together", never "1 stories")
    expect(parent).toContain('t(runs.length === 1 ? "elev.stories.counts.stories.one" : "elev.stories.counts.stories", { n: runs.length })');
  });

  it("the 'Builds · Ask after' well sits under the noted moment and the reason line, and nothing after it but the pack chip; in uiLang (the essay moved to the reader)", () => {
    const cover = parent.slice(parent.indexOf('data-module="stories-tonight"'), parent.indexOf("</section>", parent.indexOf('data-module="stories-tonight"')));
    const well = cover.indexOf('data-testid="stories-tonight-insight"');
    // V77: the cover has no title (the band's h1 is the story title) and no read button.
    expect(well).toBeGreaterThan(cover.indexOf('data-testid="stories-tonight-noted"'));
    expect(well).toBeGreaterThan(cover.indexOf('data-testid="stories-tonight-reason"'));
    expect(cover.indexOf('data-testid="stories-tonight-reason"')).toBeGreaterThan(-1);
    // after the well: only the quiet pack chip — nothing clickable
    const tail = cover.slice(well);
    expect(tail).toContain("STORY_PACK_LABEL[tonightStory.pack]");
    expect(tail).not.toMatch(/<button|onClick|<a\s|href=/);
    // NEGATIVE CONTROLS: the cover's h2 title and its read button moved to the band
    expect(cover).not.toContain("tonightStory.titleHe");
    expect(cover).not.toContain("<h2");
    expect(cover).not.toContain('t("elev.stories.tonight.cta")');
    expect(cover).toContain('t("elev.stories.tonight.builds")');
    expect(cover).toContain('t("elev.stories.tonight.askAfter")');
    expect(cover).not.toContain("parentInsight");
    // the rows read the UI language and never fall back to English in Hebrew
    expect(HERO).toContain('uiLang === "he" ? tonightStory.learningObjectiveHe : tonightStory.learningObjective');
    expect(HERO).toContain('uiLang === "he" ? tonightStory.parentReflection.questionsHe?.[0] : tonightStory.parentReflection.questions[0]');
    // The reader's insight block reads uiLang too (it is chrome, not story text).
    expect(HERO).toContain('uiLang === "he" ? activeStory.parentInsight.he : activeStory.parentInsight.en');
    expect(HERO).not.toContain('aiLang === "he" ? activeStory.parentInsight.he');
  });

  it("W2-SHELLPLAY r1 → V77: the move is stamped on the read control (the band's action), not a 586 px card; the cover fits the phone fold", () => {
    const cover = parent.slice(parent.indexOf('data-module="stories-tonight"'), parent.indexOf("</section>", parent.indexOf('data-module="stories-tonight"')));
    const move = readTonightMove(HERO);
    const stamp = move.indexOf('data-primary-move="read-tonights-story"');
    const btnOpen = move.lastIndexOf("<button", stamp);
    expect(btnOpen).toBeGreaterThan(-1);
    const btn = move.slice(btnOpen, move.indexOf("</button>", stamp));
    // nothing sits between the <button and the stamp but its own attributes
    expect(move.slice(btnOpen, stamp)).not.toContain(">");
    // the stamped element is a real button whose label is the CTA, with the loading state, disabled without a story
    expect(btn).toContain('type="button"');
    expect(btn).toContain('t("elev.stories.tonight.cta")');
    expect(btn).toContain("onClick={() => { if (!loadingId && tonightStory) void startJourney(tonightStory); }}");
    expect(btn).toContain("disabled={!tonightStory || !!loadingId}");
    expect(btn).toContain('tonightStory && loadingId === tonightStory.id');
    expect(btn).toContain('statesText("elev.states.hero.opening", he)');
    expect(btn).not.toContain("tonightStory.titleHe");
    // V77: one filled kit button, no gradient fill
    expect(btn).toContain('className="btn primary nowrap disabled:opacity-60"');
    expect(btn).not.toContain("--gradient-cta");
    expect(bandHead(parent)).toContain("action={readTonight}");
    // NEGATIVE CONTROL: the cover no longer holds the stamp or the CTA label
    expect(cover).not.toContain("data-primary-move");
    expect(cover).not.toContain('t("elev.stories.tonight.cta")');
    // W2-SHELLPLAY r2: the art band is a min-height (it now holds the hero row).
    // SHIP-FIX r3: below sm it is ONE row (avatar + hero row side by side, 100 px)
    // The phone art band is one 96 px row (56 px on a phone under 900 px tall, so Read it
    // together clears the Ask bar); sm and up keep their column heights.
    expect(cover).toContain('flex flex-row sm:flex-col items-center justify-center gap-3 sm:gap-1 w-full ${phoneShort ? "min-h-[56px] py-1" : "min-h-[96px] py-2"} sm:min-h-[168px]');
    // NEGATIVE CONTROL: the r3 148 px column band is caught
    expect(cover).not.toContain("flex flex-col items-center justify-center gap-1 w-full min-h-[112px]");
    expect(cover).toContain("lg:grid-cols-[2fr_3fr]");
    expect(cover).toContain("lg:max-w-[60ch]");
    // NEGATIVE CONTROL: the pre-V77 gradient-filled CTA is gone from the whole file
    expect(HERO).not.toContain('style={{ background: "var(--gradient-cta)", color: "var(--arbor-on-accent)" }}');
    // no cover eyebrow, no subtitle; V77: the band's H1 IS tonight's story title
    // (the generic tonight h1 only without a story), the sub names it as tonight's
    expect(cover).not.toContain('t("elev.stories.tonight.eyebrow")');
    expect(parent).not.toContain('subtitle={t("elev.stories.sub"');
    expect(HERO).toContain("const tonightTitle = tonightStory ? (he ? tonightStory.titleHe : tonightStory.title) : null;");
    const head = bandHead(parent);
    expect(head).toContain('title={tonightTitle ?? t("elev.stories.tonight.h1")}');
    expect(head).toContain("sub={tonightStory ? `${tCopy.chainTonight} · ${he ? STORY_PACK_LABEL[tonightStory.pack].he : STORY_PACK_LABEL[tonightStory.pack].en}` : undefined}");
    // NEGATIVE CONTROL: the "starring" h1 variant is gone (the h1 is the story's title)
    expect(HERO).not.toContain("elev.stories.tonight.h1.starring");
  });

  it("W2-SHELLPLAY r1 (law 8): a library tile resolves its title in the UI language", async () => {
    const { runTitle } = await import("./heroJourneys");
    const enRun = { storyId: "david-and-goliath", title: "The Small Shepherd and the Giant", language: "en" as const };
    expect(runTitle(enRun, "en")).toBe("The Small Shepherd and the Giant");
    const heTitle = runTitle(enRun, "he");
    expect(heTitle).not.toMatch(/[A-Za-z]/);
    expect(heTitle).toBe("דוד וגוליית");
    // no spec → the stored title is all there is
    expect(runTitle({ storyId: "nope", title: "Custom", language: "en" }, "he")).toBe("Custom");
    expect(HERO).not.toMatch(/>\{run\.title\}</);
    expect(HERO).not.toContain("aria-label={run.title}");
    // B-KID-85: the kid library tiles left with the kid catalogue. B-PLAY-12:
    // the parent Library tile left #/stories too — it is a text book on the
    // Comics shelf, whose title and aria-label both resolve in the UI language.
    expect((HERO.match(/runTitle\(run, uiLang === "he" \? "he" : "en"\)/g) || []).length).toBe(0);
    const comics = stripComments(read("components/tabs/ComicsTab.tsx"));
    expect(comics).toContain('const title = runTitle(run, uiLang === "he" ? "he" : "en");');
    expect(comics).toContain('aria-label={t("elev.comics.storyBook.readAria", { title })}');
  });

  it("W2-SHELLPLAY r1 (law 4): the parent branch carries no raw hex", () => {
    const door = parent.slice(0, parent.indexOf("const coverPage = (immersiveMode: boolean)"));
    expect(door).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  it("pack filter + catalogue sit in ONE collapsed disclosure, demoted (R25)", () => {
    const details = parent.indexOf('<details data-module-disclosure="stories-more"');
    const close = parent.indexOf("</details>", details);
    expect(details).toBeGreaterThan(parent.indexOf('data-module="stories-tonight"'));
    const inside = parent.slice(details, close);
    expect(inside).toContain('<section data-module="stories-catalogue" data-module-demoted');
    expect(inside).toContain('role="tablist"');
    expect(inside).toContain('t("elev.stories.more")');
    expect((parent.match(/data-module-disclosure=/g) || []).length).toBe(1);
    // The hero-first gate is never collapsed away.
    expect(parent.indexOf('data-testid="hero-first-gate"')).toBeLessThan(details);
  });

  it("no comic register token or .comic-panel on the parent branch (kit tokens only)", () => {
    // The parent door only — the player view below it (coverPage onward) is the book itself.
    const door = parent.slice(0, parent.indexOf("const coverPage = (immersiveMode: boolean)"));
    expect(door.length).toBeGreaterThan(2000);
    expect(door).not.toMatch(/var\(--comic-/);
    expect(door).not.toContain("comic-panel");
  });

  it("negative control: the pre-fix tally line is what the rule rejects", () => {
    const preFix = '{METRIC_LABELS[m]} {totalMetrics[m]}';
    expect(preFix).toContain("METRIC_LABELS");
    expect(parent).not.toContain(preFix);
  });
});

describe("W2-SHELLPLAY r2 · #/stories — one filled button, honest 'starring', Play clear of the nav", () => {
  const parent = parentBranch(HERO);
  const cover = parent.slice(parent.indexOf('data-testid="stories-cover"'), parent.indexOf("</section>", parent.indexOf('data-testid="stories-cover"')));

  it("hero-first is ONE quiet text row inside the cover art band — no PlayPanel/PlayButton on the parent page", () => {
    expect(cover).toContain('data-testid="hero-first-gate"');
    expect(cover).toContain('t("elev.stories.tonight.heroRow", { name: heroName })');
    expect(parent).not.toMatch(/<PlayPanel|<PlayButton/);
    // V77: the hero row sits in the cover art band (before the text column)
    const art = cover.indexOf('data-testid="hero-first-gate"');
    expect(art).toBeGreaterThan(cover.indexOf("flex flex-row sm:flex-col items-center justify-center"));
    expect(art).toBeLessThan(cover.indexOf('<div className="p-4 sm:p-5 lg:max-w-[60ch]">'));
    // one filled button on the page: the band's read move. No gradient fill anywhere.
    const door = readTonightMove(HERO) + parent;
    expect((door.match(/\bbtn primary\b/g) || []).length).toBe(1);
    expect((HERO.match(/\bbtn primary\b/g) || []).length).toBe(1);
    expect(readTonightMove(HERO)).toMatch(/\bbtn primary\b/);
    expect((door.match(/--gradient-cta/g) || []).length).toBe(0);
    expect((HERO.match(/--gradient-cta/g) || []).length).toBe(0);
    // the hero row itself is quiet: not filled
    const gate = cover.slice(cover.lastIndexOf("<button", art), cover.indexOf("</button>", art));
    expect(gate).not.toMatch(/btn primary|--gradient-cta|data-primary-move/);
    // NEGATIVE CONTROL: the r1 gate shape is caught
    expect('<PlayPanel tone="lav" data-testid="hero-first-gate"><PlayButton tone="clay" />').toMatch(/<PlayPanel|<PlayButton/);
  });

  it("no hero: the cover's first act is the hero row (the cover holds no read button; the band holds it), and the shell says 'starring' only once a hero exists", () => {
    // V77: the read move is the band's action, drawn before the cover (band first is fine).
    expect(parent.indexOf("action={readTonight}")).toBeGreaterThan(-1);
    expect(parent.indexOf("action={readTonight}")).toBeLessThan(parent.indexOf('data-testid="stories-cover"'));
    // Inside the cover, the hero row is the first control.
    const gate = cover.indexOf('data-testid="hero-first-gate"');
    expect(gate).toBeGreaterThan(-1);
    expect(cover.indexOf("<button")).toBe(cover.lastIndexOf("<button", gate));
    // NEGATIVE CONTROL: the cover holds no read button
    expect(cover).not.toContain("data-primary-move");
    expect(cover).not.toContain('t("elev.stories.tonight.cta")');
    expect(read("components/layout/Shell.tsx")).not.toContain('t("nav.sub." + hubSubKey');
    // v3 F-SHELL-2 re-pin (critic ruling 6): the header's hub sentence is
    // deleted everywhere, so no chrome can say "starring" before a hero exists:
    // B-SHELL-35: the Topbar prints no title at all now (the page's H1 says where you are).
    for (const f of ["components/layout/Topbar.tsx"]) {
      const src = read(f);
      expect(src, f).not.toContain("hubSubKey");
      expect(src, f).not.toContain('t("nav.sub."');
      expect(src, f).not.toContain("topbar-home-title");
    }
    // NEGATIVE CONTROL: a shell that keys the sub-line on section.id alone (no hero check) is caught
    expect('t("nav.sub." + section.id, { name: childProfile.name })').not.toContain('t("nav.sub." + hubSubKey');
    for (const lang of ["en", "he"] as const) {
      expect(translate(lang, "nav.sub.stories.noHero", { name: "Dylan" })).not.toMatch(/starring|בכיכוב/i);
    }
  });

  it("Builds is clamped to two lines below sm (Play stays above the bottom nav at 375)", () => {
    expect(cover).toContain('className="m-0 line-clamp-2 sm:line-clamp-none"');
  });

  it("the reading line is plural-keyed in both locales", () => {
    expect(translate("en", "elev.stories.counts.stories.one", { n: 1 })).toBe("1 story read together");
    expect(translate("he", "elev.stories.counts.stories.one", { n: 1 })).not.toMatch(/[A-Za-z]/);
  });
});

describe("W2-SHELLPLAY r2 · #/stories — Builds is a glance, and one moment line from the parent's own words", () => {
  const parent = parentBranch(HERO);
  const section = parent.slice(parent.indexOf('data-module="stories-tonight"'), parent.indexOf("</section>", parent.indexOf('data-module="stories-tonight"')));

  it("every curated story has a Builds phrase of at most six words in EN and HE, never the 'The child learns' sentence", () => {
    for (const s of HERO_STORIES) {
      const row = STORY_BUILDS_SHORT[s.id];
      expect(row, s.id).toBeTruthy();
      for (const lang of ["en", "he"] as const) {
        expect(row[lang].trim().split(/\s+/).length, `${s.id}/${lang}`).toBeLessThanOrEqual(6);
        expect(row[lang]).not.toMatch(/child learns|children learn|הילד לומד|\/ה\b/i);
      }
      expect(row.he, s.id).not.toMatch(/[A-Za-z]/);
    }
    expect(section).toContain("{tonightBuildsShort ?? tonightBuilds}");
    // NEGATIVE CONTROL: the r2 curriculum sentence is caught
    expect("The child learns that the fastest, shiniest path is not always the right one".split(/\s+/).length).toBeGreaterThan(6);
  });

  it("SHIP-FIX r3 → V77: the moment line quotes ONE parent-noted moment INSIDE the cover text column, above the reason line — no band above the cover, no second door into From today", () => {
    const at = section.indexOf('data-testid="stories-tonight-noted"');
    const line = section.slice(at, section.indexOf("</p>", at));
    // inside the cover's text column, after the art band, before the reason line
    expect(at).toBeGreaterThan(section.indexOf('data-testid="stories-cover"'));
    expect(at).toBeGreaterThan(section.indexOf('data-testid="hero-first-gate"'));
    expect(at).toBeGreaterThan(section.indexOf('<div className="p-4 sm:p-5 lg:max-w-[60ch]">'));
    const reason = section.indexOf('data-testid="stories-tonight-reason"');
    expect(reason).toBeGreaterThan(-1);
    expect(at).toBeLessThan(reason);
    // NEGATIVE CONTROL: there is no cover title or read move to sit above any more
    expect(section).not.toContain("tonightStory.titleHe");
    expect(section).not.toContain("<h2");
    expect(section).not.toContain('data-primary-move="read-tonights-story"');
    expect(line).toContain('borderInlineStart: "3px solid var(--arbor-peach-ink)"');
    expect(line).toContain("line-clamp-2");
    expect(line).toContain('fontFamily: "var(--font-editorial)"');
    // the locale's one quote pair, inside the bdi (Hebrew ״…״, never a Latin “…”)
    expect(line).toContain('{t("elev.loop.ms.quoted", { text: notedMoment.text })}</bdi>');
    expect(line).not.toMatch(/[\u201C\u201D]/);
    expect(line).not.toMatch(/--gradient-cta|data-primary-move|data-module|<button|onClick/);
    expect(section).toContain('!kidMode && notedMoment && (');
    // NEGATIVE CONTROL: the r3 band's second door is gone
    expect(section).not.toContain("stories-tonight-noted-cta");
    expect(translate("en", "elev.stories.tonight.builds")).toBe("Builds");
    expect(translate("en", "elev.stories.tonight.askAfter")).toBe("Ask after");
    expect(translate("he", "elev.stories.tonight.builds")).toBe("מה מתרגלים");
    expect(translate("he", "elev.stories.tonight.askAfter")).toBe("שאלה אחרי הקריאה");
    expect(translate("he", "elev.stories.tonight.h1")).toBe(translate("he", "elev.stories.tonight.mode.label"));
    expect(section).not.toContain("elev.stories.tonight.notedCta");
    for (const k of ["elev.stories.tonight.noted", "elev.stories.tonight.noted.yesterday"]) {
      expect(translate("en", k), k).not.toBe(k);
      expect(translate("he", k), k).not.toMatch(/[A-Za-z]/);
    }
  });

  it("latestNotedMoment: newest moment with the parent's words, today or yesterday only; never an incident, never older", () => {
    const now = new Date(2026, 9, 5, 19, 0);
    const at = (d: number, h: number) => new Date(2026, 9, d, h, 0).toISOString();
    const M = MOMENT_BEHAVIOR_TYPE;
    expect(latestNotedMoment([
      { id: "a", timestamp: at(5, 9), behaviorType: M, trigger: "Sang the whole bath song" },
      { id: "b", timestamp: at(5, 12), behaviorType: M, trigger: "Shared the red car" },
      { id: "c", timestamp: at(5, 15), behaviorType: "tantrum", trigger: "Fell apart at the park" },
    ], now)).toEqual({ id: "b", text: "Shared the red car", from: "today" });
    expect(latestNotedMoment([{ id: "y", timestamp: at(4, 21), behaviorType: M, trigger: "Said thank you" }], now)?.from).toBe("yesterday");
    // NEGATIVE CONTROLS: older, future, empty words and incidents give nothing
    expect(latestNotedMoment([{ id: "o", timestamp: at(2, 10), behaviorType: M, trigger: "Old" }], now)).toBeNull();
    expect(latestNotedMoment([{ id: "f", timestamp: at(5, 23), behaviorType: M, trigger: "Future" }], now)).toBeNull();
    expect(latestNotedMoment([{ id: "e", timestamp: at(5, 10), behaviorType: M, trigger: "  " }], now)).toBeNull();
    expect(latestNotedMoment([{ id: "i", timestamp: at(5, 10), behaviorType: "tantrum", trigger: "x" }], now)).toBeNull();
  });
});
