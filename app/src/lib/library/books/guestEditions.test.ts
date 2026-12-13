import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { audioStage, pageArtStates, statePlateAt, timerDelay } from "../bookArtStates";
import { awaitingRepair, bookFlowReducer, END, initialBookFlow, readPath } from "../bookFlow";
import { allBookPages } from "../bookShape";
import { bookNarrationFiles, isNameBearing, VOICE_FOLDERS } from "../narrationFiles";
import { aTinySeed, aTinySeedPlates } from "./aTinySeed";
import { bestThingEver, bestThingEverPlates } from "./bestThingEver";

const asset = (file: string) => new URL("../../../../public" + file, import.meta.url);
const provenance = readFileSync(new URL("./bookDashSources.md", import.meta.url), "utf8");

describe.each([
  { book: bestThingEver, plates: bestThingEverPlates, names: ["Melissa Fagan", "Lauren Nel", "Stefania Origgi", "Helen Moffett"] },
  { book: aTinySeed, plates: aTinySeedPlates, names: ["Nicola Rijsdijk", "Maya Marshak", "Tarryn-Anne Anderson"] },
])("$book.id guest edition", ({ book, plates, names }) => {
  it("carries the original credits and changes in both languages and has a local logo", () => {
    const { credits } = book;
    expect(credits).toBeDefined();
    expect(existsSync(asset(credits!.logo))).toBe(true);
    for (const language of ["en", "he"] as const) {
      expect(credits!.label[language]).toContain("Book Dash");
      expect(credits!.details[language]).toContain("https://creativecommons.org/licenses/by/4.0/");
      expect(credits!.details[language]).toContain(book.sourceRef);
      expect(credits!.details[language]).toContain(language === "en" ? "translated" : "תרגם");
      for (const name of names) expect(credits!.details[language]).toContain(name);
    }
  });

  it("uses named stock characters and a fully shared script", () => {
    for (const folder of VOICE_FOLDERS) expect(bookNarrationFiles(book, folder).some(isNameBearing)).toBe(false);
    for (const page of allBookPages(book)) {
      expect(page.hero).toBeNull();
      expect(page.heroAlt).toBeUndefined();
      expect(page.repair?.heroAfter).toBeUndefined();
      for (const state of [page, ...(page.artStates ?? [])]) {
        expect(state.description?.en.trim()).toBeTruthy();
        expect(state.description?.he).toMatch(/[א-ת]/);
      }
    }
  });

  it("keeps every cast layer in its phone crop and all image and sound sources local", () => {
    const check = (file: string) => {
      const prefix = `/visuals/books/${book.id}/`;
      expect(file.startsWith(prefix), file).toBe(true);
      expect(existsSync(asset(file)), file).toBe(true);
      expect(provenance).toContain("`" + file.slice(prefix.length) + "`");
    };
    for (const { file } of Object.values(plates)) check(file);
    const sounds = book.decision.choices.map(c => c.sound);
    for (const page of allBookPages(book)) {
      const cx = page.phoneCrop ?? plates[page.plateId].window.cx;
      for (const o of page.overlays ?? []) {
        check(o.file);
        const dx = (o.aspect ?? 1) * o.scale / 3;
        expect(Math.abs(o.x - cx) + dx, o.id).toBeLessThanOrEqual(.25);
        expect(o.y - o.scale, o.id).toBeGreaterThanOrEqual(0);
        expect(o.y, o.id).toBeLessThanOrEqual(1);
      }
      for (const item of page.repair?.items ?? []) {
        expect(Math.abs(item.x - cx)).toBeLessThan(.25);
        expect(item.label?.he).toBeTruthy();
        sounds.push(item.sound);
      }
      for (const state of page.artStates ?? []) if (state.sound) sounds.push(state.sound);
    }
    for (const sound of sounds) {
      expect(sound).toMatch(/^[a-z0-9-]+$/);
      expect(existsSync(asset(`/audio/kid/studio3-sfx/foley/${sound}.m4a`)), sound).toBe(true);
    }
  });

  it("offers a read-through first and every exploration rejoins the same story and closing line", () => {
    const [main] = book.decision.choices;
    expect(main.label.en).toBe("Read on");
    expect(main.branch.some(page => page.repair || page.artStates)).toBe(false);
    const downstream = book.pages.slice(book.pages.findIndex(page => page.id === book.rejoinPageId));
    expect(downstream.at(-1)?.closing).toBeDefined();
    for (const choice of book.decision.choices) {
      let state = bookFlowReducer(book, initialBookFlow(), { type: "open" });
      const path = readPath(book, choice.id);
      for (const page of path) {
        expect(state.at).toBe(page.id);
        if (page.id === book.decision.pageId) {
          state = bookFlowReducer(book, state, { type: "choose", choiceId: choice.id });
          state = bookFlowReducer(book, state, { type: "go" });
          continue;
        }
        if (page.repair) {
          expect(awaitingRepair(book, state)).toBe(true);
          for (const item of [...page.repair.items].reverse()) {
            state = bookFlowReducer(book, state, { type: "repair", itemId: item.id });
          }
          expect(awaitingRepair(book, state)).toBe(false);
        }
        state = bookFlowReducer(book, state, { type: "next" });
      }
      expect(state.at).toBe(END);
      expect(path.slice(-downstream.length)).toEqual(downstream);
    }
  });
});

it("keeps roots and canopy in order on every route, even with no narration or a finished recording", () => {
  const page = aTinySeed.pages.find(p => p.id === aTinySeed.rejoinPageId)!;
  const states = pageArtStates(page, key => !!aTinySeedPlates[key]);
  expect(states.map(state => state.id)).toEqual(["roots", "canopy"]);
  expect(statePlateAt(states, 1)).toBe("PLroots");
  expect(statePlateAt(states, 2)).toBe("PLtree");
  for (const stage of [0, 1]) {
    expect(timerDelay(states, stage, true)).toBeNull();
    expect(audioStage(states, stage, { ended: true, positionMs: 2000, durationMs: 2000 }, {})).toBe(stage);
  }
  expect(aTinySeed.pages.find(p => p.plateId === "PLportrait")?.text.en).toContain("Nobel Peace Prize");
  expect(aTinySeed.pages.at(-1)?.closing?.en).toContain("remember Wangari");
});

it("pairs different materials with distinct sounds and keeps Muzi's house as the gift", () => {
  const [, sticks, leaves] = bestThingEver.decision.choices;
  expect(sticks.sound).toMatch(/^wood-/);
  expect(leaves.sound).toBe("bush");
  expect(bestThingEver.pages.at(-1)?.plateId).toBe("PLhouse");
  expect(bestThingEver.pages.at(-1)?.closing?.en).toContain("Gogo");
});
