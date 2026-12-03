/**
 * KS3 E2: Calm Builder on the Game Cut kit. The room is an illustrated stage
 * (not white chips), every thing is a shipped picture (tray, room and recap),
 * the first path needs no reading, and the saved creation stays a `corner`.
 * ?studioNext=0 keeps the original builder.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", kept: [] as unknown[] }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (key: string) => key }) }));
vi.mock("../../../../context/ArborContext", () => ({ useArborOptional: () => ({ childProfile: { id: "synthetic-corner-child", kidTheme: "film3d" } }) }));
vi.mock("../../game/GameShell", () => ({ GameShell: ({ children }: { children: ReactNode }) => <div data-test-shell="">{children}</div>, GameFinish: () => null }));
vi.mock("../../audio/kidAudio", () => ({ useKidReadAloudMuted: () => false, kidSfx: () => {}, onKidHush: () => () => {} }));
vi.mock("../studioCreations", () => ({ useStudioCreations: () => ({ items: h.kept, loaded: true, isCurrent: () => true }) }));
vi.mock("../StudioPlayHero", () => ({ StudioPlayHero: () => <span data-test-hero="" /> }));

import CalmBuilder from "./CalmBuilder";
import CalmCorner, { CORNER_SPOTS } from "./CalmCorner";
import { CORNER_PICTURES } from "./cornerArt";
import { CALM_CORNER_COPY } from "./calmCornerCopy";
import { CORNER_OBJECTS } from "./gameRules";
import { resetStudioNextFlagForTests } from "../studioNextFlag";
import { CreationPreview } from "../StudioCreationResult";
import { StudioResumeContext } from "../studioPlace";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(here, "../../../../../public");
const store = new Map<string, string>();
beforeEach(() => {
  h.lang = "en"; h.kept = []; store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  resetStudioNextFlagForTests();
});
afterEach(() => { vi.unstubAllGlobals(); resetStudioNextFlagForTests(); });

describe("KS3 E2: Calm Builder, the Game Cut", () => {
  it.each(["en", "he"] as const)("%s: an illustrated full-bleed room on the kit stage, the hero in it, six floor spots and a tray of pictures", lang => {
    h.lang = lang;
    const html = renderToStaticMarkup(<CalmCorner />);
    expect(html).toContain('data-play-stage="calm-builder"');
    expect(html).toMatch(/<img class="cc-room" src="\/visuals\/studio-v2\/film\/room-calm-480\.webp"/);
    expect(html).toContain("data-test-hero");
    expect(html.match(/data-cc-spot="/g)).toHaveLength(CORNER_SPOTS.length);
    for (const object of CORNER_OBJECTS) expect(html).toContain(`data-cc-pick="${object}"`);
    expect(html.match(/data-corner-picture="/g)).toHaveLength(CORNER_OBJECTS.length);
    // No white text chips: the old builder's chip rows and glyph tokens are gone.
    expect(html).not.toMatch(/studio-game-button|studio-corner-token|lucide-panda|lucide-shopping-basket/);
    expect(html).toContain(`dir="${lang === "he" ? "rtl" : "ltr"}"`);
    expect(html).toContain(CALM_CORNER_COPY[lang].say.hello);
    // "My corner is ready" waits for a first thing.
    expect(html).toMatch(/<button type="button" class="play-button" data-tone="go"[^>]*disabled=""[^>]*data-cc-done=""/);
  });
  it("KS3-H-2: opened by Continue, the open-my-corner control is the cued one on arrival", () => {
    h.kept = [{ creation: { kind: "corner", layout: ["cushion", null, null, null, null, null], light: "day", scene: "garden" } }];
    const openTag = (html: string) => html.match(/<button[^>]*data-cc-open=""[^>]*>/)?.[0];
    const plain = openTag(renderToStaticMarkup(<CalmCorner />));
    expect(plain).toBeDefined();
    expect(plain).not.toContain("data-cue");
    const cued = openTag(renderToStaticMarkup(<StudioResumeContext.Provider value={true}><CalmCorner /></StudioResumeContext.Provider>));
    expect(cued).toContain('data-cue="true"');
  });
  it("every corner thing is a shipped picture, for the room, the tray and the recap", () => {
    for (const object of CORNER_OBJECTS) expect(existsSync(path.join(PUBLIC, CORNER_PICTURES[object])), object).toBe(true);
  });
  it("the words come in both languages, the same keys, and Aya never speaks as herself or judges", () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => typeof v === "object" ? keys(v).map(x => `${k}.${x}`) : [k]);
    expect(keys(CALM_CORNER_COPY.he).sort()).toEqual(keys(CALM_CORNER_COPY.en).sort());
    for (const lang of ["en", "he"] as const) for (const line of Object.values(CALM_CORNER_COPY[lang].say)) {
      expect(line).not.toMatch(/\b(I|I'm|my|me)\b|good job|well done|perfect|כל הכבוד|מצוין/i);
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(8);
    }
  });
  it("the switch: next games on draw the Game Cut corner; ?studioNext=0 keeps the original builder", () => {
    expect(renderToStaticMarkup(<CalmBuilder />)).toContain('data-play-stage="calm-builder"');
    store.set("arbor.flags.studioNext", "0"); resetStudioNextFlagForTests();
    const legacy = renderToStaticMarkup(<CalmBuilder />);
    expect(legacy).not.toContain("data-play-stage");
    expect(legacy).toContain('class="studio-corner bop-stage"');
  });
  it("the recap draws the very things that were placed, as pictures (the original builder keeps its glyphs)", () => {
    const creation = { kind: "corner", layout: ["lamp", null, "panda", null, "cushion", null], light: "evening", scene: "garden" } as const;
    const html = renderToStaticMarkup(<CreationPreview childId="synthetic-corner-child" creation={creation} />);
    expect([...html.matchAll(/data-corner-picture="(\w+)"/g)].map(m => m[1])).toEqual(["lamp", "panda", "cushion"]);
    expect(html).not.toMatch(/lucide-/);
    store.set("arbor.flags.studioNext", "0"); resetStudioNextFlagForTests();
    expect(renderToStaticMarkup(<CreationPreview childId="synthetic-corner-child" creation={creation} />)).not.toContain("data-corner-picture");
  });
  it("the source keeps tokens only and saves the same `corner` creation", () => {
    const css = readFileSync(path.join(here, "calmCorner.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|--mk-(?:night|indigo)/);
    expect(readFileSync(path.join(here, "CalmCorner.tsx"), "utf8")).toContain('creation={{ kind: "corner", layout: [...finished.layout], light: finished.light, scene: finished.scene }}');
  });
});
