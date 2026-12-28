import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * F-CHILD-2 — Moments (#/timeline) source contract. The route's stamps come
 * from the leaf (TimelineTab); the body is counts only, logical CSS only and
 * keeps every control on the 44 px floor.
 *
 * AB-Child-D re-pin (design system 2030): Moments is ONE dated journal — the
 * ask card, two weeks by day, the area chips, then week groups of area-tinted
 * quote cards on a date spine — with the rail Waiting for you · Arbor noticed
 * · the reassurance note. The three views (areas · time · places), the
 * stepper, "Start here", the kind tiles, the range menu and "How to read this
 * page" are retired; their guardrails (counts only, no verdict colour, logical
 * CSS, the 44 px floor) carry over to the new files.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(path.resolve(here, rel), "utf8").replace(/\r\n/g, "\n");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const body = read("MomentsBody.tsx");
const css = read("moments.css");
const mychild = read("mychild.css");
const journal = read("journal.css");
const waiting = read("WaitingQueue.tsx");
const noticed = read("ArborNoticed.tsx");
const noticedModel = read("noticed.ts");
const timeline = read("../tabs/TimelineTab.tsx");
const code = strip(body);
const newCode = [code, strip(waiting), strip(noticed), strip(noticedModel)];

describe("AB-Child-D Moments: one dated journal", () => {
  // Painted home, 28 Dec 2026: the family's words come first. The title is on the painted head, then which
  // moments, then the weeks; the days and the ask card follow (was: ask, days, chips, weeks).
  it("opens on the painted title, then the area chips and the weeks, then the days and the ask card — no views, stepper or guide", () => {
    expect(body).toContain("<ChildStrip title={reader ? t(\"kept.title\", { name: firstName }) : c.title}");
    const order = ["{!reader && filterChips}", "{journal}", "{!reader && stripCard}", "{!reader && askCard}"].map(s => body.indexOf(s));
    expect(order.every(i => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const retired of ["data-moments-views", "role=\"tablist\"", "MOMENTS_VIEWS", "startHere", "howToRead", "ReadGuide", "IndexRow", "MomentsAreas", "moments-range"]) expect(code).not.toContain(retired);
  });

  it("the filter is one group of pressed chips read from ?area= / ?kind=hard; a day narrows further and toggles off", () => {
    expect(body).toContain('parseJournalFilter(query.get("area"), query.get("kind"))');
    expect(body).toContain('role="group" aria-label={c.filtersLabel} className="mj-filters" data-moments-filters');
    expect(body).toContain("aria-pressed={filter === chip.id}");
    expect(body).toContain("onClick={() => setDay(cur => (cur === d.id ? null : d.id))}");
    expect(body).toContain("aria-pressed={day === d.id}");
  });

  it("each row is the parent's words, large, with its area's dot and name · place · who and Details (the evidence sheet)", () => {
    expect(body).toContain('className="mj-row" style={vars}');
    expect(body).toContain('{t("elev.loop.ms.quoted", { text: title(o) })}');
    expect(body).toContain("[place, byLine(o)].filter(Boolean)");
    expect(body).toContain('data-testid="moments-card-open" onClick={() => openMomentCard(o)}');
    // Who kept it comes from the record's provenance, never a guessed name.
    expect(body).toContain('if (log?.captureSource === "co_parent") return c.by.coParent;');
  });

  it("S5C1-05: only the parent's own words wear quotation marks; a catalogue title or fallback label reads plain", () => {
    expect(body).toMatch(/inTheirWords\(o\)\s*\?\s*<span className="mj-q" dir="auto">\{t\("elev\.loop\.ms\.quoted"/);
    expect(body).toContain('<span className="mj-q plain" dir="auto" data-plain-title>{title(o)}</span>');
    expect(body).toMatch(/const inTheirWords[\s\S]*?return v\.type === "keepsake" \|\| v\.type === "word" \|\| v\.type === "goal_note" \|\| v\.type === "fact";/);
  });

  it("S5C1-01: on a phone the area chips scroll in one row and never shrink", () => {
    expect(journal).toMatch(/\.ds \.jfc \{ flex: none;/);
    expect(journal).toContain(".ds.mj-phone .mj-filters { flex-wrap: nowrap; overflow-x: auto;");
  });

  it("the rail: Waiting for you, Arbor noticed, then the reassurance note", () => {
    const rail = body.slice(body.indexOf('<aside className="mj-rail">'));
    expect(rail.indexOf("{waiting}")).toBeLessThan(rail.indexOf("{noticed}"));
    expect(rail.indexOf("{noticed}")).toBeLessThan(rail.indexOf("{note}"));
    // Painted home, 28 Dec 2026: a photo the family added is part of the row, large.
    expect(body).toContain('className="mj-photo" src={photo}');
    expect(body).toContain('<WaitingQueue key={childProfile.id} variant="rail" now={now} />');
    expect(noticed).toContain("c.noticedFoot(name)");
  });

  it("the leaf owns the stamps: the body spreads them and never writes its own", () => {
    expect(code).not.toContain("data-module");
    expect(code).not.toContain("data-primary-move");
    expect(body.match(/\{\.\.\.toolbarModule\}/g)).toHaveLength(2); // desk and phone branches, one rendered
    expect(body).toContain('<div {...viewModule} className="mj-journal" data-testid="moments-journal">');
    expect(body.match(/\{\.\.\.primaryMoveProps\}/g)).toHaveLength(1);
    for (const section of ["kinds", "newest", "shelves"]) expect(body).toContain(`{...sectionModules.${section}}`);
    expect(timeline).toContain('const toolbarModule = { "data-module": "moments-toolbar" };');
    expect(timeline).toContain('const viewModule = { "data-module": "moments-view" };');
  });

  it("counts only: no share, no denominator, no progress shape, no verdict colour", () => {
    for (const source of newCode) {
      expect(source).not.toMatch(/%/);
      expect(source).not.toMatch(/\{\w+\}\s*\/\s*\{\w+\}|\bof \{/);
      expect(source).not.toMatch(/ProgressBar|RadialProgress|progressbar|aria-valuenow/);
      expect(source).not.toMatch(/--arbor-(success|danger|warning|error)|text-(green|red)-|bg-(green|red)-/);
    }
    // An area colour names the area; a hard moment its kind (rose), never a state.
    expect(body).toContain('isKind(o, "hard") ? "var(--k-hard)"');
    expect(css).not.toMatch(/%\s*\)|width:\s*\d+%/);
    for (const sheet of [mychild, journal]) expect(sheet).not.toMatch(/--arbor-(success|danger|warning|error)/);
    expect(journal).not.toMatch(/width:\s*\d+%/);
  });

  it("Arbor noticed reads when and where only, never a hard moment, and names how many moments it rests on", () => {
    expect(noticedModel).toContain('!isKind(o, "hard")');
    expect(noticed).toContain("c.momentsN(r.moments.length)");
  });

  it("logical CSS only, and every directional glyph mirrors", () => {
    for (const source of [code, css, mychild, journal, strip(waiting), strip(noticed)]) {
      expect(source).not.toMatch(/\b(margin|padding|border)-(left|right)\b|(^|[\s;{])(left|right)\s*:|text-align:\s*(left|right)/m);
      expect(source).not.toMatch(/\b(marginLeft|marginRight|paddingLeft|paddingRight|borderLeft|borderRight)\b/);
      expect(source).not.toMatch(/\b(ml|mr|pl|pr|left|right)-\d/);
    }
    const arrows = body.match(/<Icon name="(arrow_forward|chevron_right)"[^>]*>/g) ?? [];
    expect(arrows.length).toBeGreaterThan(0);
    for (const arrow of arrows) expect(arrow).toContain('className="rtl:-scale-x-100"');
  });

  it("44 px floor on every control", () => {
    expect(journal).toMatch(/\.ds \.wq-pick select \{[^}]*min-height: 44px/);
    for (const rule of [".jchip", ".jfc", ".jbtn", ".mj-open", ".mj-text", ".mj-ask .mj-ask-in"]) {
      expect(journal, rule).toMatch(new RegExp(`\\.ds ${rule.replace(/\./g, "\\.")} \\{[^}]*min-height: 44px`));
    }
    expect(journal).toMatch(/\.ds \.mj-more \{[^}]*min-height: 48px/);
    expect(journal).toMatch(/\.ds \.mj-mic \{[^}]*min-height: 44px/);
    expect(journal).toMatch(/\.ds \.mj-day \{[^}]*min-height: 52px/);
    expect(css).toContain(".moments button, .moments-evidence button { min-height: var(--touch-min);");
    for (const sheet of [css, journal]) expect(sheet).not.toMatch(/min-height:\s*(?:[0-3]?\d|4[0-3])px/);
  });

  it("counts only the parent's kept record; the evidence sheet frosts the page behind it", () => {
    // S5C2-01: the kept record (isMomentRecord inside fileOnRecord, pinned in portraitRings.test) filed the Portrait's way.
    expect(body).toContain("fileOnRecord(record.observations.filter(o => o.childId === childProfile.id), milestones)");
    expect(body).toContain("<Surface open={!!selected} onClose={() => closeSelection()} scrimBlur title=");
  });

  it("the evidence sheet is a Sheet below lg; asking and discussing open Talk only through seedCoach", () => {
    expect(body).toContain("const Surface = compact ? Sheet : Modal;");
    expect(body).toContain('seedCoach({ prompt, source: "child-portrait" })');
    expect(body).toContain('seedCoach({ prompt: words, source: "moments-ask" })');
    expect(code).not.toMatch(/setActiveTab\("(talk|coach)"\)/);
    // The ask card's mic keeps a new moment by voice (the capture sheet), never a bare capture.
    expect(code).not.toContain("openCaptureSheet()");
    expect(body).toContain('openCaptureSheet({ mode: "voice" })');
  });
});
