/**
 * TJB-21 — the Behaviors hub's primary move sat at y898.
 *
 * Two rules, guarded here because neither can be read off a screenshot:
 *
 *  1. SECTION ORDER — hero → capture → echo → guide shelf → log list, with the
 *     static `beh.next.*` banner (213 px of copy that rendered regardless of
 *     data) gone. Proved by the order of the marker strings in the source; the
 *     negative control is the pre-fix arrangement, pasted below, which the same
 *     checker rejects.
 *  2. THE RESTING SHELF — at most three matched guides, and a door that reaches
 *     the whole catalogue. `restingGuides` is pure, so the count is a rule; the
 *     door and the full-catalogue branch are read from the source.
 *
 * Node env: there is no jsdom in this repo, so the render-time acceptance
 * (capture input `top < 700` at 390 px) belongs to the orchestrator.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RESTING_GUIDES, restingGuides } from "./HardMomentsSection";
import { todayLiveSource } from "../../testTodaySource";

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, "..", "..");
const read = (rel: string) => readFileSync(path.join(SRC, rel), "utf8");

/** Markers in the order the parent meets them on #/behaviors. */
const MARKERS = [
  // NEXTLEVEL r1: the HubHero is cut; the capture question is the page's H1.
  { name: "capture", re: /aria-label=\{t\("beh\.captureTitle"\)\}/ },
  { name: "echo", re: /behaviors-pattern-echo/ },
  // N-Hard V77: the stage and its rail (the patterns), then stop 3, the closest guides.
  { name: "patterns", re: /data-module="behaviors-patterns"/ },
  { name: "guides", re: /<HardMomentGuides/ },
];

/** null when the order holds; else the first pair that is out of order. */
function outOfOrder(source: string): string | null {
  let prev = -1;
  let prevName = "";
  for (const m of MARKERS) {
    const at = source.search(m.re);
    if (at < 0) return `${m.name} missing`;
    if (at < prev) return `${m.name} before ${prevName}`;
    prev = at;
    prevName = m.name;
  }
  return null;
}

describe("TJB-21 — Behaviors section order", () => {
  const source = read("components/tabs/BehaviorsTab.tsx");

  it("renders capture → echo → patterns → guides (N-Hard V77), with the record linked to Journal", () => {
    expect(source).not.toMatch(/<HubHero/);
    expect(outOfOrder(source)).toBeNull();
    // N-Hard V77: the record's door is the rail's last row (RowLink stamps the same test id).
    expect(source).toContain('testId="behaviors-journal-link"');
    expect(source).toContain('requestJournalFilter("hard")');
    expect(source).not.toMatch(/grouped\.map|beh\.activeLogs/);
  });

  it("the static YOUR NEXT STEP banner is gone", () => {
    // The banner's three copy keys, and the heading it labelled.
    expect(source).not.toMatch(/t\("beh\.next\.(eyebrow|title|body|plan)"\)/);
    expect(source).not.toContain('aria-labelledby="behavior-next-step"');
  });

  it("NEGATIVE CONTROL: the pre-fix order (banner between hero and capture) fails", () => {
    // The shape the file had at 7208d0db, reduced to its markers.
    const prefix = [
      "<HubHero",
      'aria-labelledby="behavior-next-step"',
      't("beh.next.title")',
      'aria-label={t("beh.captureTitle")}',
      "behaviors-pattern-echo",
      // The guides between the stage and the rail: the V77 order puts them last.
      "<HardMomentGuides phone />",
      'data-module="behaviors-patterns"',
    ].join("\n");
    expect(outOfOrder(prefix)).toBe("guides before patterns");
    expect(prefix).toMatch(/t\("beh\.next\.title"\)/);
  });
});

describe("TJB-21 — the guide shelf rests at three, and the door keeps every guide", () => {
  const source = read("components/behaviors/HardMomentsSection.tsx");
  const cards = ["a", "b", "c", "d", "e"];

  it("shows at most three guides at rest", () => {
    expect(RESTING_GUIDES).toBe(3);
    expect(restingGuides(cards, [])).toHaveLength(3);
    expect(restingGuides(cards, ["e", "d", "c", "b"])).toHaveLength(3);
  });

  it("prefers the guides matched to the parent's own logs", () => {
    expect(restingGuides(cards, ["e", "d"])).toEqual(["e", "d"]);
  });

  it("never rests on an empty shelf when nothing is matched yet (day 0)", () => {
    expect(restingGuides(cards, [])).toEqual(["a", "b", "c"]);
    expect(restingGuides([], [])).toEqual([]);
  });

  it("the door exists, is two-way, and the open branch renders the full list", () => {
    expect(source).toContain('data-testid="hard-moments-door"');
    expect(source).toMatch(/aria-expanded=\{expanded\}/);
    // `all` is every available card under the active category filter; the
    // resting branch is `featured`. Both branches feed the same grid, so no
    // guide can be reachable in one and unreachable in the other.
    // NEXTLEVEL r1: both branches pass through ordered() (the held guide first).
    expect(source).toMatch(/const visible = expanded \? ordered\(all\) : ordered\(featured\)/);
    expect(source).toMatch(/setExpanded\(\(v\) => !v\)/);
  });

  it("the category filter only mounts with the open catalogue", () => {
    expect(source).toMatch(/\{expanded && \(\s*<div className="flex flex-wrap items-center gap-2" role="group"/);
  });

  it("NEGATIVE CONTROL: the pre-fix grid (whole catalogue, no door) fails both source rules", () => {
    const prefix = 'const visible = activeCategory === "all" ? cards : cards.filter((card) => card.category === activeCategory);';
    expect(prefix).not.toMatch(/const visible = expanded \? all : featured;/);
    expect(prefix).not.toContain('data-testid="hard-moments-door"');
  });
});

/**
 * B-ASKJB-31 — "Hard moment now": ONE sheet over the pilot guides with doors
 * from Ask, Behaviors and Today. Opening or reading a card makes no request;
 * every door hides after the pilot expires (injected clock); the card is never
 * seeded into the prompt (clinical veto).
 */
describe("B-ASKJB-31 — the Hard moment now sheet and its doors", async () => {
  const { hardMomentSheetCards, hardMomentSheetOrder } = await import("./HardMomentNowSheet");
  const { HARD_MOMENT_PILOT } = await import("../../content/pilotRelease");
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const SHEET = strip(read("components/behaviors/HardMomentNowSheet.tsx"));
  const SHELF = strip(read("components/behaviors/HardMomentsSection.tsx"));
  const COACH = strip(read("components/tabs/CoachTab.tsx"));
  const TODAY = strip(todayLiveSource());
  const SHELL = strip(read("components/layout/Shell.tsx"));
  const CTX = strip(read("context/ArborContext.tsx"));
  const inPilot = new Date(Date.parse(HARD_MOMENT_PILOT.expiresAt) - 7 * 86_400_000);
  const afterPilot = new Date(Date.parse(HARD_MOMENT_PILOT.expiresAt) + 1000);
  const refusals = [0, 1, 2].map((i) => ({ behaviorType: "Transition Refusal", timestamp: new Date(inPilot.getTime() - i * 86_400_000).toISOString() }));

  it("a child with 3 'Transition Refusal' logs sees the matched card first; nothing is dropped", () => {
    const { ordered, matchedIds } = hardMomentSheetCards({ now: inPilot, ageMonths: 48, locale: "en" }, refusals);
    expect(matchedIds.length).toBeGreaterThan(0);
    expect(ordered[0].id).toBe(matchedIds[0]);
    const none = hardMomentSheetCards({ now: inPilot, ageMonths: 48, locale: "en" }, []);
    expect(ordered.map((c) => c.id).sort()).toEqual(none.ordered.map((c) => c.id).sort());
    expect(hardMomentSheetOrder([{ id: "a" }, { id: "b" }, { id: "c" }], [{ id: "c" }, { id: "x" }]).map((c) => c.id)).toEqual(["c", "a", "b"]);
  });

  it("NEXTLEVEL critic r1 — one thing in a hard moment: ≤ 3 record matches lead, the rest wait behind 'Something else'", async () => {
    const { hardMomentSheetLead, SHEET_LEAD_MAX } = await import("./HardMomentNowSheet");
    expect(SHEET_LEAD_MAX).toBe(3);
    const many = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
    const { lead, rest } = hardMomentSheetLead(many);
    expect(lead.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(rest.map((c) => c.id)).toEqual(["d", "e"]);
    // The lead row renders `lead`, never every match; the categories sit inside one <details>.
    expect(SHEET).toContain("{lead.map(chip)}");
    expect(SHEET).not.toContain("{matched.map(chip)}");
    expect(SHEET).toMatch(/<details data-testid="hard-moment-now-else"/);
    expect(SHEET).toContain('t("hm.now.else")');
    // Law 6: the groups only drop the lead cards, so every card stays one tap away.
    expect(SHEET).toContain("!leadIds.has(c.id)");
  });

  it("after the pilot expires the sheet offers nothing, EN and HE (every door's gate)", () => {
    expect(hardMomentSheetCards({ now: afterPilot, ageMonths: 48, locale: "en" }, refusals).ordered).toEqual([]);
    expect(hardMomentSheetCards({ now: afterPilot, ageMonths: 48, locale: "he" }, refusals).ordered).toEqual([]);
  });

  // F-TALK-1 re-pin: Ask's door left the chip row for the composer's add
  // tray. CoachTab passes it only while a guide is available; the composer
  // renders the button only when it is passed.
  it("every door is gated on availableHardMomentCards (Ask tray door, Behaviors shelf, Today tile)", () => {
    expect(COACH).toContain("const composerHardMoment = hardMomentGuides.length > 0 ? () => openHardMomentNow() : undefined;");
    expect(COACH).toContain("onHardMoment={composerHardMoment}");
    expect(COACH).toContain("availableHardMomentCards({ now, ageMonths: ageMonthsFromProfile(childProfile, now)");
    const COMPOSER = strip(read("components/companion/CompanionComposer.tsx"));
    expect(COMPOSER).toMatch(/\{onHardMoment && <button type="button" className="companion-tray-hard" data-testid="coach-hard-moment-now" onClick=\{\(\) => \{ closeTools\(\); onHardMoment\(\); \}\}/);
    expect(SHELF).toMatch(/if\s*\(cards\.length\s*===\s*0\)\s*return null/);
    expect(SHELF).toContain("onClick={() => openHardMomentNow(card.id)}");
    // v4 re-pin (blueprint decision 6): Today's door is the launcher rail's
    // hard-moment button, on every screen, gated the same way; Now has none.
    const RAIL = strip(read("components/companion/CompanionWorkspace.tsx"));
    // H03 re-pin: the rail is the Arbor Line; the gate stays here and the door is the Line's.
    expect(RAIL).toContain("onHardMoment={() => openHardMomentNow()}");
    expect(strip(read("components/line/ArborLine.tsx"))).toContain('data-testid="launcher-hard-moment" onClick={onHardMoment}');
    expect(RAIL).toContain("availableHardMomentCards({ now: at, ageMonths: ageMonthsFromProfile(childProfile, at)");
    expect(TODAY).not.toContain("openHardMomentNow");
  });

  it("one sheet, mounted once in Shell, opened through the context seam", () => {
    expect((SHELL.match(/<HardMomentNowSheet\b/g) ?? []).length).toBe(1);
    expect(CTX).toContain("const openHardMomentNow = (cardId?: string) =>");
    for (const rel of ["components/tabs/CoachTab.tsx", "components/behaviors/HardMomentsSection.tsx", "components/companion/NowView.tsx"]) {
      expect(strip(read(rel)), rel).not.toMatch(/<HardMomentNowSheet\b/);
    }
  });

  // H01 (Release 2, G-CLIN lifted): the guard flips deliberately. Opening or reading a card still
  // sends nothing; only the guide's "Talk it through" sends the governed seed, through one seam.
  it("opening or reading a card never reaches /chat; only the guide's Talk sends the governed seed", () => {
    for (const [name, code] of [["sheet", SHEET], ["shelf", SHELF]] as const) {
      expect(code, name).not.toMatch(/seedCoach|fetch\(|api\.|sendToCoach|handleChatSend/);
    }
    expect(SHELF).not.toContain("buildHardMomentSeedPrompt");
    expect(SHEET.match(/buildHardMomentSeedPrompt\(/g)).toHaveLength(1);
    expect(COACH).not.toContain("buildHardMomentSeedPrompt");
    expect(COACH).not.toContain("publishedHardMomentCards");
    // A card this age no longer publishes falls back to the reference card.
    expect(SHEET).toContain("setAskHardMomentRef(card.id);");
    expect(COACH).toContain('data-testid="coach-hard-moment-ref"');
    // The reference card is display-only: nothing on the send path reads it.
    expect(CTX).not.toMatch(/askHardMomentRef[^\n]*\bbody\b|JSON\.stringify\([^)]*askHardMomentRef/);
  });

  it("'Try this tonight' books the governed doNow with source 'hard-moment' via the one seam", () => {
    expect(SHEET).toContain('acceptHardMomentStep(card.id, { now: new Date(), ageMonths: context.ageMonths, locale }, "standard", acceptTodayAction)');
  });

  it("neutral ink: no red/coral/peach/pink token, no 'SOS', the guide renders through HardMomentGuideContent; chips ≥44 px", () => {
    expect(SHEET).not.toMatch(/--arbor-(red|coral|peach|pink|clay)/);
    expect(SHEET).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(SHEET).not.toMatch(/\bSOS\b/);
    expect(SHEET).toContain("<HardMomentGuideContent");
    const chip = SHEET.slice(SHEET.indexOf('data-testid="hard-moment-now-chip"'), SHEET.indexOf('data-testid="hard-moment-now-chip"') + 400);
    expect(chip).toMatch(/min-h-11 min-w-11/);
  });

  it("the sheet copy exists in EN and HE, with no Latin on HE and no SOS in either", async () => {
    const { en, he } = await import("../../lib/i18n");
    for (const k of ["hm.now.title", "hm.now.pick", "hm.now.matched", "hm.now.back", "hm.now.else", "hm.now.tryTonight", "hm.now.talk", "hm.now.none", "hm.ref.eyebrow", "hm.ref.note", "hm.ref.open", "hm.ref.dismiss"]) {
      expect(en[k], k).toBeTruthy();
      expect(he[k], k).toBeTruthy();
      expect(he[k], k).not.toMatch(/[A-Za-z]/);
      expect(`${en[k]} ${he[k]}`).not.toMatch(/\bSOS\b/i);
    }
    expect(he["hm.now.title"]).toBe("רגע קשה עכשיו");
  });
});

/**
 * Critic round 1 (behaviors · product · P0) — the shelf called the guides
 * "reviewed" while the content says the pilot guides have had no individual
 * clinical review. While the release is an editorial pilot, no hm.* or
 * elev.closeloop.hm.* string may claim review or approval, in either locale.
 */
describe("hard-moment copy claims only what the pilot release can back", async () => {
  const { HARD_MOMENT_PILOT } = await import("../../content/pilotRelease");
  const i18n = await import("../../lib/i18n");
  const closeloop = await import("../../lib/i18nElevation/closeloop");
  const CLAIM = /review|vetted|approved|נבדק|שנבדקו|מאושר|מאושרים/i;
  it("no hm.* / elev.closeloop.hm.* string says reviewed, vetted, נבדק or מאושר", () => {
    expect(HARD_MOMENT_PILOT.kind).toBe("editorial-pilot");
    const offenders: string[] = [];
    for (const dict of [i18n.en, i18n.he, closeloop.en, closeloop.he]) {
      for (const [k, v] of Object.entries(dict)) {
        if ((k.startsWith("hm.") || k.startsWith("elev.closeloop.hm.")) && CLAIM.test(String(v))) offenders.push(`${k}: ${v}`);
      }
    }
    expect(offenders).toEqual([]);
  });
  it("the shelf sub names the pilot in both locales", () => {
    expect(i18n.en["hm.sub"]).toMatch(/pilot/i);
    expect(i18n.he["hm.sub"]).toMatch(/פיילוט/);
  });
});

/**
 * Critic r1 (W2-ASKJB behaviors, design P1 G1): the capture card names its
 * move in a visible label, its field holds two lines (no mid-sentence clip),
 * the send arrow keeps the page's only primary fill ("Find the pattern" is an
 * outline secondary), and the hero's zero line is a quiet muted teach line.
 */
describe("critic r1 — behaviors capture reads first, one primary fill", async () => {
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const BEH = strip(read("components/tabs/BehaviorsTab.tsx"));
  const HERO = strip(read("components/ui/HubHero.tsx"));
  const i18n = await import("../../lib/i18n");
  it("a visible heading names the move (the H1 on an empty week), in both locales", () => {
    // Critic r2: the 2-row field is gone (it swallowed keystrokes); the
    // heading is the page's H1 when the hero is absent (no data this week).
    // NEXTLEVEL r1: ONE H1 on every week — the hero (and its counter trio) is
    // cut; the week's count is one muted line, never a three-column row.
    expect(BEH).not.toMatch(/<HubHero|stats=\{\[/);
    expect(BEH.match(/data-testid="behaviors-capture-label"/g)).toHaveLength(1);
    // v10.1: the page's h1 is the Moments frame's ("Hard moments"); the
    // action-first question leads the capture card as its h2.
    expect(BEH).toMatch(/<h2 data-testid="behaviors-capture-label"[^>]*>\s*\{t\("beh\.capture\.label", \{ name: behFirst \}\)\}/);
    expect(BEH).toContain("<FrameHead phone={!desk} kicker={hc.kicker} startHere={v.startHere} title={hc.title}");
    expect(BEH).toContain('t(heroStats.events === 1 ? "elev.beh.week.one" : "elev.beh.week", { n: heroStats.events })');
    expect(i18n.en["beh.capture.label"]).toContain("{name}");
    expect(i18n.he["beh.capture.label"]).toContain("{name}");
  });
  it("one primary fill at rest: none on the hub's capture (QuickCaptureBar is neutral); Find the pattern is outline", () => {
    const find = BEH.slice(BEH.indexOf('data-testid="behaviors-find-pattern"') - 200, BEH.indexOf('data-testid="behaviors-find-pattern"') + 400);
    expect(find).not.toMatch(/gradientCta|gradient-cta|gradient-primary/);
    // Capture opens the shared sheet: no competing inline-form primary.
    const fills = BEH.split("\n").filter((l) => /<button\b/.test(l) && /T\.gradientCta/.test(l));
    expect(fills).toHaveLength(0);
    expect(BEH).not.toMatch(/<form|<motion\.form/);
    const modal = strip(read("components/overview/QuickLogModal.tsx"));
    // B-ASKJB-47: the sheet's save is the solid accent fill, no gradient.
    // Painted home, 28 Dec 2026: that fill lives in ui/dialog.css, shared by every dialog.
    expect(modal).toMatch(/type="submit"[^\n]+className="dlg-btn dlg-pri /);
    const fill = /\.dlg-pri[^{]*\{([^}]*)\}/.exec(read("components/ui/dialog.css"))?.[1] ?? "";
    expect(fill).toMatch(/background: var\(--/);
    expect(fill).not.toMatch(/gradient/);
  });
  it("the hero zero line is muted, regular weight", () => {
    const zero = HERO.slice(HERO.indexOf("{allZero && zeroLine && ("), HERO.indexOf("{zeroLine}"));
    expect(zero).toContain('color: "var(--arbor-muted)"');
    expect(zero).not.toMatch(/font-bold|p\.ink/);
  });
});

/** B-ASKJB-NEW-1f (4) — the shelf names why its guides are here, in the page's one warm accent. */
describe("B-ASKJB-NEW-1f — chosen-for note on the shelf", async () => {
  const i18n = await import("../../lib/i18n");
  const SHELF = read("components/behaviors/HardMomentsSection.tsx");
  it("keyed EN + HE with {name}; muted under the tiles; no verdict words", () => {
    for (const d of [i18n.en, i18n.he]) {
      expect(d["hm.chosenFor"]).toContain("{name}");
      expect(d["hm.chosenFor"]).not.toMatch(/review|risk|score|נבדק|סיכון/i);
    }
    const note = SHELF.slice(SHELF.indexOf('data-testid="hard-moments-chosen"'), SHELF.indexOf("</p>", SHELF.indexOf('data-testid="hard-moments-chosen"')));
    // Critic r2: the warm accent moved into the capture card; the shelf's
    // note is a muted line under the tiles.
    expect(note).toContain('color: "var(--arbor-muted)"');
    expect(note).not.toMatch(/--arbor-peach/);
    expect(note).toContain('t("hm.chosenFor", { name: childFirst })');
    expect(SHELF.indexOf('data-testid="hard-moment-tiles"')).toBeLessThan(SHELF.indexOf('data-testid="hard-moments-chosen"'));
  });
});

/**
 * Critic r2 (W2-ASKJB behaviors). Guide tiles above the fold at 375; the
 * capture is the one sheet; one warm line; a 7/5 grid at lg.
 */
describe("critic r2 — behaviors: guides under the capture, one warm line, no stretched column", async () => {
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const BEH = strip(read("components/tabs/BehaviorsTab.tsx"));
  const SHELF = strip(read("components/behaviors/HardMomentsSection.tsx"));
  const i18n = await import("../../lib/i18n");
  it("the shelf's tiles come right after its heading as a snap row, 'All {n} guides' trailing", () => {
    expect(SHELF.indexOf('id="hard-moments-title"')).toBeLessThan(SHELF.indexOf('data-testid="hard-moment-tiles"'));
    expect(SHELF.indexOf('data-testid="hard-moment-tiles"')).toBeLessThan(SHELF.indexOf('t("hm.sub")'));
    expect(SHELF).toMatch(/flex snap-x snap-mandatory gap-2 overflow-x-auto/);
    const at = SHELF.indexOf('data-testid="hard-moment-tiles"');
    const row = SHELF.slice(at, SHELF.indexOf("{expanded && (", at));
    expect(row).toContain('data-testid="hard-moments-door"');
    expect(row).toContain('t("elev.closeloop.hm.allGuides", { n: cards.length })');
    expect(SHELF).toMatch(/<h3 id="hard-moments-title" className="t-md"/);
  });
  it("v10.3: the My child frame — capture in the band, the guides on the stage, the patterns in the rail", () => {
    // The band carries the one way to log (the primary move); the stage holds
    // the hour, the capture question, the echo and the guides; the rail the patterns.
    expect(BEH).toContain('<section data-module="behaviors-capture" data-primary-move="log-behavior" className="hm-capture" aria-label={t("beh.captureTitle")}>');
    expect(BEH).toContain("switcher={<KindSwitch kind=\"hard\" />} action={capture}");
    // N-Hard V77: the stage's last-time card, then stop 3's closest guides (the shelf's own state).
    expect(BEH).toContain("<HardMomentLastTimeCard phone={!desk} />");
    expect(BEH).toContain('<div data-module="behaviors-hard-moments" className="min-w-0"><HardMomentGuides phone={!desk} /></div>');
    expect(BEH).toContain('<section data-module="behaviors-patterns" className="mstack hm-patterns" aria-label={t("beh.analyze")}>');
    expect(BEH).toContain('<aside className="rlc">{readGuide}{helpedTile}{patterns}</aside>');
    expect(BEH).not.toContain('data-module="behaviors-record"');
    // DOM order: capture → patterns (the rail) → shelf (stop 3); the phone stacks them the same way.
    const cap = BEH.indexOf('data-module="behaviors-capture"');
    const shelf = BEH.indexOf('data-module="behaviors-hard-moments"');
    const record = BEH.indexOf('data-module="behaviors-patterns"');
    expect(cap).toBeLessThan(record);
    expect(record).toBeLessThan(shelf);
    expect(BEH).toContain("<div className=\"mstack\" style={{ gap: 14 }}>{stage}{readGuide}{helpedTile}{patterns}</div>");
  });
  it("P1-NEXTLEVEL critic r2 — one warm moment: while the held 'Last time' row shows, the capture warm line is quiet sans muted text", () => {
    const at = BEH.indexOf('data-testid="behaviors-warm-line"');
    const line = BEH.slice(at, BEH.indexOf(">", at));
    // B-DATA-16: the section's lead row also shows for words the parent logged as used.
    expect(BEH).toContain("const heldRowShown = heldRowsSince(actionLoop ?? [], 0).length > 0 || behaviorLogs.some((l) => !!scriptCard(l.coRegulationScript));");
    expect(line).toContain('style={heldRowShown ? { fontFamily: "var(--font-sans)", color: "var(--arbor-muted)" } :');
  });
  it("one warm line in the capture card: the parent's own words (<= 70 chars) or the top guide by name, EN + HE", () => {
    const at = BEH.indexOf('data-testid="behaviors-warm-line"');
    const line = BEH.slice(at, BEH.indexOf("</p>", at));
    expect(line).toContain("var(--font-editorial)");
    expect(line).toContain('background: "var(--arbor-peach-soft)", color: "var(--arbor-peach-ink)"');
    expect(BEH).toContain("words.length > 70 ? `${words.slice(0, 70).trimEnd()}");
    // "Last time you wrote" never quotes a conversation proposal, an Arbor draft or a co-parent's note.
    expect(BEH).toMatch(/\.filter\(\(l\) => \(l\.trigger \|\| ""\)\.trim\(\) && parentWritten\(l\)\)/);
    // NEXTLEVEL r1 (Law 8): the page direction on the paragraph, the words an auto island, the day its own.
    expect(line).toContain('dir={uiLang === "he" ? "rtl" : "ltr"}');
    expect(line).toContain("<bdi dir=\"auto\">{uiLang === \"he\" ? \"„\" : \"“\"}{warmLine.words}{\"”\"}</bdi>");
    expect(line).toContain("<bdi>{warmLine.day}</bdi>");
    for (const d of [i18n.en, i18n.he]) {
      expect(d["beh.warm.quote"]).toContain("{words}");
      expect(d["beh.warm.guide"]).toContain("{guide}");
      expect(`${d["beh.warm.quote"]} ${d["beh.warm.guide"]}`).not.toMatch(/\d|%|streak|score|רצף|ציון/i);
    }
    for (const k of ["beh.warm.guide", "beh.warm.quote"]) expect(i18n.he[k].replace(/\{\w+\}/g, "")).not.toMatch(/[A-Za-z]/);
  });
});
