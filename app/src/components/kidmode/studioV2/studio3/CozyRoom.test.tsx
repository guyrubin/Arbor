/** KS-08 Cozy World: the rendered room, EN and HE: the decorating tray, the lamp, the little
 *  lights, the evening dim, the room the child left, and the kept rug and bowl. Synthetic child
 *  and creations only. Taps are the browser check's (kids-studio3-browser.mjs). */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", creations: [] as { creation: unknown }[] }));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: 6, birthDate: "2020-01-01", languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {}, kidHush: () => undefined }));
vi.mock("../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));
vi.mock("../studioCreations", () => ({ useConfirmedStudioCreations: () => ({ loaded: true, items: h.creations }) }));

import Studio3Room from "./Studio3Room";
import CozyKept from "./CozyKept";
import { cozyRoomKey } from "./cozyRoomModel";
import { COZY_LIGHT_SPOTS } from "./CozyRoom";

const noop = () => {};
const room = (r: "cozy" | "sound" = "cozy") => renderToStaticMarkup(<Studio3Room room={r} onActivity={noop} onGarage={noop} onBooks={noop} />);
const kept = () => renderToStaticMarkup(<CozyKept childId="kid" lang={h.lang} />);
const tag = (html: string, attr: string) => html.match(new RegExp(`<[a-z]+[^>]*${attr}[^>]*>`))?.[0] ?? "";

function memoryStorage(seed: Record<string, string> = {}) {
  const m = new Map(Object.entries(seed));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, String(v)); }, removeItem: (k: string) => { m.delete(k); }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}

beforeEach(() => { h.lang = "en"; h.creations = []; });
afterEach(() => { vi.unstubAllGlobals(); });

describe("KS-08 Cozy World room", () => {
  it("the cozy room carries the tray (Lamp · Little lights · Evening), the lamp and nine little lights; other rooms do not", () => {
    const html = room();
    expect(html).toContain("data-s3-cozy");
    expect(tag(html, 'data-cozy-tray=""')).toMatch(/role="group"[^>]*aria-label="My room"/);
    expect(tag(html, 'data-cozy-chip="lamp"')).toMatch(/aria-pressed="true"/);
    expect(tag(html, 'data-cozy-chip="lights"')).toMatch(/aria-pressed="false"/);
    expect(html).toMatch(/data-cozy-chip="lamp"[^>]*>Lamp</);
    expect(html).toMatch(/data-cozy-chip="lights"[^>]*>Little lights</);
    expect(html).toMatch(/data-cozy-chip="time"[^>]*>Evening</);
    expect(tag(html, "data-cozy-lamp=")).toMatch(/data-cozy-lamp="on"[^>]*aria-pressed="true"[^>]*aria-label="Lamp"/);
    expect(html).toContain("/visuals/studio-v2/bop/item-lamp.webp");
    expect(html).toContain('data-cozy-lights="off"');
    expect(html.match(/data-cozy-lights="off"[^>]*>((?:<i [^>]*><\/i>)+)/)?.[1].match(/<i /g)).toHaveLength(9);
    expect(html).not.toContain("data-s3-evening");
    const sound = room("sound");
    expect(sound).not.toContain("data-cozy-tray");
    expect(sound).not.toContain("data-s3-cozy");
  });

  it("the nine little lights hang round the top of the window, inside the plate and below the kid bar's edge", () => {
    expect(COZY_LIGHT_SPOTS).toHaveLength(9);
    for (const p of COZY_LIGHT_SPOTS) { expect(p.x).toBeGreaterThan(30); expect(p.x).toBeLessThan(70); expect(p.y).toBeGreaterThan(10); expect(p.y).toBeLessThan(45); }
    expect(COZY_LIGHT_SPOTS[4].x).toBeCloseTo(50, 0);
    expect(COZY_LIGHT_SPOTS[0].y).toBeCloseTo(COZY_LIGHT_SPOTS[8].y, 1);
  });

  it("no Keep my room (the board's gated P2) and no score words", () => {
    const html = room();
    expect(html).not.toMatch(/keep my room/i);
    h.lang = "he";
    expect(room()).not.toContain("לשמור את החדר");
  });

  it("Hebrew: the board's words and the host line's meaning (the child's room)", () => {
    h.lang = "he";
    const html = room();
    expect(tag(html, 'data-cozy-tray=""')).toContain('dir="rtl"');
    expect(html).toMatch(/data-cozy-chip="lamp"[^>]*>מנורה</);
    expect(html).toMatch(/data-cozy-chip="lights"[^>]*>אורות קטנים</);
    expect(html).toMatch(/data-cozy-chip="time"[^>]*>ערב</);
    expect(html).toContain("בואו נעשה את החדר שלכם.");
    expect(html).not.toContain("לשלנו");
  });

  it("the room the child left comes back: lamp off, lights on, evening (the plate dimmed, the chip says Daytime)", () => {
    vi.stubGlobal("localStorage", memoryStorage({ [cozyRoomKey("kid")]: JSON.stringify({ lamp: false, lights: true, evening: true }) }));
    const html = room();
    expect(tag(html, "data-studio3-room=")).toContain("data-s3-evening");
    expect(html).toContain('data-cozy-lamp="off"');
    expect(html).toContain('data-cozy-lights="on"');
    expect(tag(html, 'data-cozy-chip="lamp"')).toMatch(/aria-pressed="false"/);
    expect(tag(html, 'data-cozy-chip="lights"')).toMatch(/data-on="true"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-cozy-chip="time"[^>]*data-on="true"[^>]*>Daytime</);
  });

  it("another child's room is not this child's", () => {
    vi.stubGlobal("localStorage", memoryStorage({ [cozyRoomKey("kid-2")]: JSON.stringify({ lamp: false, lights: true, evening: true }) }));
    const html = room();
    expect(html).not.toContain("data-s3-evening");
    expect(html).toContain('data-cozy-lamp="on"');
  });
});

describe("A2-11 Cozy World: the room's objects open the makers (KS-08)", () => {
  const doors = { window: "season-dial", throw: "stitch-garden", shelf: "mend-bowl", calm: "calm-builder" } as const;
  it("the window, the stitched blanket, the shelf and the calm cushion are the doors, named in EN and HE; no table, no coloured-cushion door", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = room();
      const names = lang === "he" ? { window: "חלון", throw: "שמיכה רקומה", shelf: "מדף", calm: "כרית טורקיז" } : { window: "Window", throw: "Stitched blanket", shelf: "Shelf", calm: "Teal cushion" };
      for (const key of Object.keys(doors) as (keyof typeof doors)[]) {
        const t = tag(html, `data-studio3-spot="${key}"`);
        expect(t, `${lang} ${key}`).toMatch(/^<button type="button"/);
        expect(t, `${lang} ${key}`).toContain('aria-expanded="false"');
        expect(t, `${lang} ${key}`).toContain(`, ${names[key]}"`);
      }
      expect(html).not.toContain('data-studio3-spot="table"');
      for (const c of ["cushion-amber", "cushion-blue"]) expect(tag(html, `data-studio3-spot="${c}"`)).not.toContain("aria-expanded");
    }
  });
  it("A2-12: the bottles on the table are a toy with its own name (no Play, no door), EN and HE", () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const t = tag(room(), 'data-studio3-spot="bottles"');
      expect(t, lang).toMatch(/^<button type="button"/);
      expect(t, lang).not.toContain("aria-expanded");
      expect(t, lang).toContain(`aria-label="${lang === "he" ? "בקבוקונים" : "Little bottles"}"`);
      expect(room()).not.toContain('data-studio3-open="bottles"');
    }
  });
});

describe("KS-08 Cozy World: kept creations", () => {
  const textile = { kind: "textile", cloth: "sage", motifs: [{ flower: "tulip", cell: 5, thread: 2 }] };
  const bowl = { kind: "bowl", glaze: "rose", pattern: 1, seams: [0, 1, 2, 3, 4] };
  it("nothing kept: the plain room (no rug, no bowl); the wall shelf is there, Mend the Bowl's door", () => {
    expect(kept()).toBe("");
    const html = room();
    expect(tag(html, 'data-cozy-shelf=""')).toMatch(/aria-hidden="true"/);
    expect(tag(html, 'data-studio3-spot="shelf"')).toMatch(/aria-label="[^"]+, Shelf"/);
  });
  it("a kept cloth lies on the floor as the rug, drawn by the maker's own art", () => {
    h.creations = [{ creation: textile }];
    const html = kept();
    expect(html).toMatch(/data-cozy-rug="sage"/);
    expect(tag(html, "data-cozy-rug=")).toMatch(/role="img"[^>]*aria-label="Your stitched rug"/);
    expect(html).toContain('class="sg-scene');
    expect(html).not.toContain("data-cozy-bowl");
  });
  it("a kept bowl sits on the shelf, EN and HE", () => {
    h.creations = [{ creation: bowl }, { creation: { kind: "bottle" } }];
    let html = kept();
    expect(html).toContain("data-cozy-shelf-bowl");
    expect(html).toMatch(/aria-label="Gold-mended bowl"[^>]*data-cozy-bowl="rose"/);
    expect(html).not.toContain("data-cozy-rug");
    h.lang = "he";
    html = kept();
    expect(html).toContain('aria-label="קערה מתוקנת בזהב"');
  });
});
