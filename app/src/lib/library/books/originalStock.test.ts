import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { audioStage, overlayHiddenAt, pageArtStates, statePlateAt, timerDelay } from "../bookArtStates";
import { bookFlowReducer, END, initialBookFlow, readPath } from "../bookFlow";
import { allBookPages } from "../bookShape";
import { bookPictureBriefs, lintManuscript, manuscriptBand } from "../manuscriptLint";
import { bookNarrationFiles, isNameBearing } from "../narrationFiles";
import { bookPlateFindings } from "../platePolicy";
import { togetherPrompt } from "../readMode";
import { cloudWhoHeldItIn, cloudWhoHeldItInPlates } from "./cloudWhoHeldItIn";
import { echoMap, echoMapPlates } from "./echoMap";
import { lastLittleSound, lastLittleSoundPlates } from "./lastLittleSound";

const stock = [
  { book: lastLittleSound, plates: lastLittleSoundPlates },
  { book: echoMap, plates: echoMapPlates },
  { book: cloudWhoHeldItIn, plates: cloudWhoHeldItInPlates },
];

for (const { book, plates } of stock) describe(book.id, () => {
  it("is self-contained, bilingual and has no private cast or narration", () => {
    expect(lintManuscript(book, { plateBriefs: bookPictureBriefs(book) })).toEqual([]);
    expect(bookPlateFindings(book, plates)).toEqual([]);
    const en = bookNarrationFiles(book, "en");
    const he = bookNarrationFiles(book, "he-m");
    expect(en.map(f => f.file)).toEqual(he.map(f => f.file));
    expect(he).toEqual(bookNarrationFiles(book, "he-f"));
    expect([...en, ...he].some(isNameBearing)).toBe(false);
    const files = new Set([...Object.values(plates).map(p => p.file), ...Object.values(book.decision.choiceArt ?? {})]);
    const samples = new Set(book.decision.choices.map(c => c.sound));
    for (const page of allBookPages(book)) {
      expect(page.hero).toBeNull();
      expect(page.description?.en && page.description.he).toBeTruthy();
      for (const o of page.overlays ?? []) files.add(o.file);
      for (const i of page.repair?.items ?? []) samples.add(i.sound);
      for (const stage of page.artStates ?? []) {
        expect(stage.description?.en && stage.description.he).toBeTruthy();
        expect(stage.overlays.every(id => page.overlays?.some(o => o.id === id))).toBe(true);
        samples.add(stage.sound);
      }
    }
    for (const file of files) {
      expect(file).toMatch(/^\/visuals\//);
      expect(readFileSync(new URL("../../../../public" + file, import.meta.url)).toString("ascii", 8, 12), file).toBe("WEBP");
    }
    for (const sample of samples) {
      expect(sample).toMatch(/^[a-z0-9-]+(?: [a-z0-9-]+){0,3}$/);
      for (const note of sample!.split(" ")) {
        const path = new URL("../../../../public/audio/kid/studio3-sfx/foley/" + note + ".m4a", import.meta.url);
        expect(readFileSync(path).toString("ascii", 4, 8), note).toBe("ftyp");
      }
    }
  });

  for (const choice of book.decision.choices) it("keeps the " + choice.id + " route child-paced through the last page", () => {
    let flow = bookFlowReducer(book, initialBookFlow(), { type: "open" });
    for (const page of readPath(book, choice.id)) {
      expect(flow.at).toBe(page.id);
      expect(togetherPrompt("bedtime", book, flow)).toBeNull();
      if (page.id === book.decision.pageId) {
        const selected = bookFlowReducer(book, flow, { type: "choose", choiceId: choice.id });
        expect(selected.choiceId).toBeNull();
        flow = bookFlowReducer(book, selected, { type: "go" });
        continue;
      }
      const states = pageArtStates(page, key => !!plates[key]);
      states.forEach((state, index) => {
        if (!state.waitForTap) return;
        expect(timerDelay(states, index, true)).toBeNull();
        expect(audioStage(states, index, { positionMs: 2000, durationMs: 2000, ended: true }, {})).toBe(index);
      });
      for (const item of page.repair?.items ?? []) {
        expect(bookFlowReducer(book, flow, { type: "next" })).toEqual(flow);
        flow = bookFlowReducer(book, flow, { type: "repair", itemId: item.id });
      }
      if (page.echo) expect(page.echo[choice.id]?.en).toBeTruthy();
      flow = bookFlowReducer(book, flow, { type: "next" });
    }
    expect(flow.at).toBe(END);
    expect(bookFlowReducer(book, flow, { type: "toCover" })).toEqual(initialBookFlow());
  });
});

it("uses the preschool ceiling without loosening the five-only or school-age decision rules", () => {
  expect(manuscriptBand(lastLittleSound)).toBe("3-4");
  expect(lastLittleSound.decision.choices).toHaveLength(2);
  expect(manuscriptBand({ ageBands: ["60m"] })).toBe("5-7");
  expect(manuscriptBand({ ageBands: ["36m", "60m", "6-8y"] })).toBe("5-7");
  const invalid = structuredClone(lastLittleSound);
  invalid.decision.choices[1].type = "third";
  expect(lintManuscript(invalid).map(h => h.rule)).toEqual(["choice"]);
});

it("reveals a different end of Mouse first on the second reading", () => {
  const [moon, star] = lastLittleSound.decision.choices.map(c => c.branch[0]);
  expect(moon.repair?.ordered).toBe(true);
  expect(moon.repair?.items.map(i => i.id)).toEqual(["moon", "star"]);
  const states = pageArtStates(star, key => !!lastLittleSoundPlates[key]);
  expect(statePlateAt(states, 1)).toBe("PLpeek");
  expect(statePlateAt(states, 2)).toBe(moon.plateId);
});

it("the visual route builds out then back even in silence, and the same three notes accompany both", () => {
  const page = echoMap.pages.find(p => p.id === "p7")!;
  const states = pageArtStates(page, key => !!echoMapPlates[key]);
  expect(states.map(state => state.sound)).toEqual(["wood-1 wood-2 bell-d5", "wood-1 wood-2 bell-d5"]);
  const visible = (at: number) => states[1].overlays.filter(id => !overlayHiddenAt(states, at, id));
  expect(visible(0)).toEqual([]);
  expect(visible(1)).toEqual(["outward", "signal"]);
  expect(visible(2)).toEqual(["outward", "signal", "return", "hollow-strip"]);
});

describe("The Cloud Who Held It In", () => {
  const book = cloudWhoHeldItIn;
  const page = (id: string) => allBookPages(book).find(p => p.id === id)!;
  const states = (id: string) => pageArtStates(page(id), key => !!cloudWhoHeldItInPlates[key]);
  const shown = (id: string, at: number) => page(id).overlays!.map(o => o.id).filter(key => !overlayHiddenAt(states(id), at, key));

  it("turns on company: the cloud comes down by itself, and no page there asks the reader to do anything", () => {
    for (const id of ["p6", "p11"]) {
      expect(page(id).repair, id).toBeUndefined();
      expect(states(id).some(s => s.waitForTap), id).toBe(false);
      expect(shown(id, 1), id).toEqual(expect.arrayContaining(["cloud-far", "chock-near", "pep", "aya"]));
      expect(shown(id, 1), id).not.toContain("cloud-down");
      expect(shown(id, 2), id).toEqual(expect.arrayContaining(["cloud-down", "chock-over", "pep", "aya"]));
      expect(shown(id, 2), id).not.toEqual(expect.arrayContaining(["cloud-far"]));
      expect(shown(id, 2), id).not.toEqual(expect.arrayContaining(["chock-near"]));
      expect(timerDelay(states(id), 1, true), id).toBeGreaterThanOrEqual(3000);
    }
  });

  it("ends on what Chock did the first time, in both languages, and never says what it means", () => {
    const moved = { en: "Chock moved over.", he: "צ׳וק זז קצת הצידה." };
    for (const lang of ["en", "he"] as const) {
      expect(JSON.stringify(page("p6").text[lang])).toContain(moved[lang]);
      expect(JSON.stringify(book.pages.at(-1)!.closing![lang]).replace(/["\]}]+$/, "").endsWith(moved[lang])).toBe(true);
    }
    const told = allBookPages(book).map(p => p.text.en).join(" ").toLowerCase();
    expect(told).not.toMatch(/\b(feelings?|sad|scared|afraid|lonely|brave|okay to|learned|lesson)\b/);
  });

  it("each idea leaves the cloud as full as before, and the other two get tried on the way back", () => {
    const echo = page(book.rejoinPageId).echo!;
    expect(page(book.rejoinPageId).text.en).toBe("Not one drop.");
    expect(echo.a.en).not.toContain("squeezed");
    expect(echo.b.en).not.toContain("tickled");
    expect(echo.c.en).not.toContain("sang");
  });

  it("the rain starts with one drop, and each further drop waits for the reader", () => {
    expect(states("p8").slice(1).map(s => s.waitForTap)).toEqual([true, true]);
    const landed = [1, 2, 3].map(at => shown("p8", at).filter(key => /^(drop|wet)-/.test(key)).length);
    expect(landed).toEqual([1, 2, 3]);
  });

  it("draws the friends only from shipped cut-outs and paints no one into its own files", () => {
    for (const p of [book.cover, ...allBookPages(book)]) for (const o of p.overlays ?? []) {
      const friend = /^(aya|chock|pep)(-(near|over|waits|wet))?$/.test(o.id);
      expect(o.file.startsWith(friend ? "/visuals/studio-v2/" : `/visuals/books/${book.id}/overlays/`), `${p.id}/${o.id}`).toBe(true);
    }
  });
});
