/** KS-05 Story Stage (KIDS-07): the rendered stage in English and Hebrew. Synthetic child only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", age: 4 }));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Dylan Example", gender: "boy", age: h.age, birthDate: new Date(Date.UTC(2026 - h.age, 0, 1)).toISOString().slice(0, 10), languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (k: string) => k }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {}, kidHush: () => undefined }));
vi.mock("../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));

import StoryStage from "./StoryStage";
import { STAGE_START, stageReduce, storyStageCopy } from "./storyStageModel";
import { STUDIO3_STAGE } from "../../../../lib/studio3Art";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(HERE, "..", "..", "..", "..", "..", "public");
const noop = () => {};
const render = (initial = STAGE_START) => renderToStaticMarkup(<StoryStage onActivity={noop} initial={initial} />);

beforeEach(() => { h.lang = "en"; h.age = 4; });

describe("StoryStage render", () => {
  it("empty: three spots, six props in the tray, Undo and Act it out off, Make a puppet on", () => {
    const html = render();
    expect(html).toContain('data-studio3-stage="empty"');
    expect(html.match(/data-stage-spot="/g)).toHaveLength(3);
    expect(html.match(/data-stage-tray="/g)).toHaveLength(6);
    expect(html).toMatch(/<button[^>]*data-stage-undo=""[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*data-stage-act=""[^>]*disabled=""/);
    expect(html).toContain("data-stage-puppet");
    expect(html).toContain(storyStageCopy("en").say.start);
    expect(html).toContain('dir="ltr"');
  });
  it("acting: the curtain, the placed prop wobbling and the prop's authored part", () => {
    const s = [{ type: "pick", prop: "basket" }, { type: "place", spot: 1 }, { type: "act" }].reduce((a, x) => stageReduce(a, x as never), STAGE_START);
    const html = render(s);
    expect(html).toContain('data-studio3-stage="acting"');
    expect(html).toContain("data-stage-curtain");
    expect(html).toMatch(/data-acting="true"[^>]*><span[^>]*data-stage-prop="basket"/);
    expect(html).toContain(storyStageCopy("en").propActs.basket);
    expect(html).toMatch(/data-stage-tray="basket"[^>]*data-out="true"|data-out="true"[^>]*data-stage-tray="basket"/);
  });
  it("Hebrew: the stage reads RTL, the picture stays LTR, every label is Hebrew", () => {
    h.lang = "he";
    const html = render();
    const he = storyStageCopy("he");
    expect(html).toMatch(/<section[^>]*dir="rtl"/);
    expect(html).toContain('class="s3-stage__plate" dir="ltr"');
    for (const word of [he.undo, he.act, he.puppet, he.say.start, he.propNames.map]) expect(html).toContain(word);
    expect(html).not.toContain(storyStageCopy("en").act);
  });
  it("ages 3–5 get the young (72 px) targets", () => {
    expect(render()).toContain('data-young="true"');
    h.age = 7;
    expect(render()).toContain('data-young="false"');
  });
  it("the art it draws is on disk", () => {
    for (const p of [STUDIO3_STAGE.plate.src800, STUDIO3_STAGE.plate.srcLarge, STUDIO3_STAGE.props]) expect(existsSync(path.join(PUBLIC, p)), p).toBe(true);
  });
});
