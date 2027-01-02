import { afterEach, expect, it, vi } from "vitest";
import { keepPostcard, readPostcard, picnicPage, picnicProp, type Picnic } from "./moonPicnic";

const fresh: Picnic = { route: [], offset: 0, together: false };
const allowed = ["skyshift", "sneak", "clay-theatre", "bloom-brook", "skyshift", "unknown"];

it("offers a finite, branching picnic only inside the current room and age filters", () => {
  for (const together of [true, false]) {
    for (const offset of [0, 1, 4]) {
      const story: Picnic = { route: [], offset, together };
      for (let step = 0; step < 3; step++) {
        const page = picnicPage(allowed, story);
        expect(page.length).toBe(3);
        expect(page.options).toHaveLength(2);
        for (const id of page.options) {
          expect(allowed).toContain(id);
          expect(story.route).not.toContain(id);
          expect(picnicProp(id, "he")).toMatch(/[א-ת]/);
          expect(picnicProp(id, "en")).toMatch(/[a-z]/);
        }
        story.route.push(page.options[step % 2]);
      }
      expect(picnicPage(allowed, story).options).toEqual([]);
    }
  }
});

it("forgets unavailable props and shortens the story when a room closes", () => {
  const story: Picnic = { ...fresh, route: ["skyshift", "sneak", "sneak"] };
  expect(picnicPage(["sneak", "clay-theatre"], story)).toEqual({ route: ["sneak"], length: 2, options: ["clay-theatre"] });
  expect(picnicPage([], story)).toEqual({ route: [], length: 0, options: [] });
  expect(picnicPage(allowed, { ...fresh, offset: 1 }).options).not.toEqual(picnicPage(allowed, fresh).options);
});

it("gives a confirmed creation the first invitation only while its maker is allowed", () => {
  expect(picnicPage([...allowed, "calm-builder"], fresh, "calm-builder").options[0]).toBe("calm-builder");
  expect(picnicPage(allowed, fresh, "calm-builder")).toEqual(picnicPage(allowed, fresh));
});

afterEach(() => vi.unstubAllGlobals());

it("keeps just a chosen ending and props, respects sibling and room boundaries, and erases it", () => {
  const store = new Map<string,string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k,v), removeItem: (k: string) => store.delete(k) });
  const story: Picnic = { route: ["sneak", "skyshift"], ending: "dance", offset: 2, together: true };
  expect(keepPostcard("guest", story)).toBe(false);
  expect(keepPostcard("kid-a", { ...story, ending: undefined })).toBe(false);
  expect(store.size).toBe(0);
  expect(keepPostcard("kid-a", story)).toBe(true);
  expect([...store.keys()]).toEqual(["arbor.kids.moonPostcard.kid-a"]);
  expect(readPostcard("kid-b", allowed)).toBeNull();
  expect(readPostcard("kid-a", ["sneak"])).toBeNull();
  expect(readPostcard("kid-a", allowed)).toEqual({ route: story.route, ending: "dance" });
  expect(keepPostcard("kid-a", null)).toBe(true);
  expect(store.size).toBe(0);
});

it("treats malformed and unavailable postcard storage as optional", () => {
  vi.stubGlobal("localStorage", { getItem: () => '{"route":["sneak","sneak"],"ending":"dance"}' });
  expect(readPostcard("kid-a", allowed)).toBeNull();
  expect(keepPostcard("kid-a", null)).toBe(false);
});
