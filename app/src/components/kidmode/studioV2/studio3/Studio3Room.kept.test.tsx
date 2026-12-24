/** Stream G (checklist #19, #20): a room's pin for an activity whose souvenir the child has earned
 *  reads "Kept" (EN) / "שמור אצלי" (HE), the object's name says so, and an unplayed activity keeps
 *  its Play pin. Synthetic child and souvenirs only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", souvenirs: [] as { kind: string; refId: string }[], confirmed: true }));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: 6, languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: h.souvenirs, loaded: true, confirmed: h.confirmed }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));

import Studio3Room from "./Studio3Room";

const noop = () => {};
const room = () => renderToStaticMarkup(<Studio3Room room="trail" onActivity={noop} onGarage={noop} onBooks={noop} />);
const spot = (html: string, key: string) => html.match(new RegExp(`<button[^>]*data-studio3-spot="${key}"[^>]*>`))?.[0] ?? "";

beforeEach(() => { h.lang = "en"; h.souvenirs = []; h.confirmed = true; });

describe("Studio3Room: Kept marks (checklist #19)", () => {
  it("no souvenir: every door is its own button (a stitched felt edge, no icon over it), none says Kept", () => {
    const html = room();
    expect(spot(html, "bush")).toContain('data-kept="false"');
    expect(html).not.toContain("data-studio3-kept");
    const doors = [...html.matchAll(/<button[^>]*data-studio3-spot="([^"]+)"[^>]*aria-expanded="false"/g)].map((m) => m[1]);
    expect(doors.length).toBeGreaterThan(3);
    expect([...html.matchAll(/data-door-stitch="([^"]+)"/g)].map((m) => m[1])).toEqual(doors);
    for (const key of doors) expect(spot(html, key), key).toMatch(/aria-label="[^"]+"/);
    expect(html).not.toContain("data-door-mark");
  });
  it("an earned souvenir (Memory, the bush): data-kept, the Kept pill and the name, EN and HE", () => {
    h.souvenirs = [{ kind: "world", refId: "memory" }];
    const html = room();
    expect(spot(html, "bush")).toContain('data-kept="true"');
    expect(spot(html, "barrel")).toContain('data-kept="false"');
    expect(html).toContain('data-studio3-kept="bush"');
    expect(html).toMatch(/data-studio3-kept="bush"[^>]*>.*?Kept/);
    expect(spot(html, "bush")).toMatch(/aria-label="[^"]+, Kept"/);
    h.lang = "he";
    const he = room();
    // The pin box stays LTR with the plate (its insets must not flip); only its word reads RTL.
    expect(he).toMatch(/data-studio3-kept="bush"[^>]*>(?:(?!<\/span>).)*<span dir="rtl">שמור אצלי<\/span>/);
    expect(he).not.toMatch(/<span[^>]*class="s3-pin s3-pin--kept"[^>]*dir=/);
    expect(he).toContain("שמור אצלי");
    expect(spot(he, "bush")).toMatch(/aria-label="[^"]+, שמור אצלי"/);
  });
  it("a book souvenir, or a souvenir read the listener has not settled, marks nothing", () => {
    h.souvenirs = [{ kind: "book", refId: "memory" }];
    expect(room()).not.toContain("data-studio3-kept");
    h.souvenirs = [{ kind: "world", refId: "memory" }];
    h.confirmed = false;
    expect(room()).not.toContain("data-studio3-kept");
  });
});
