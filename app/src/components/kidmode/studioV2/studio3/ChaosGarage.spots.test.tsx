/** G1 (GC beats 1 and 5): the Chaos Garage plate has its own objects to touch, each with an EN and
 *  HE line and a sound the garage already loads, kept off the rover; the bench drawer holds one
 *  comic secret that grants nothing kept or counted. KS3-H-1: every room activity's one-line
 *  description stays short enough for the room's Play button to hold it on one line at 390 px.
 *  Synthetic child only. */
import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: 6, languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }), parseSoundManifest: (x: unknown) => x }));

import ChaosGarage, { GARAGE_SPOTS, garageDrawerBeat } from "./ChaosGarage";
import { studio3Copy } from "./studio3Copy";
import { GARAGE_SFX, GARAGE_SPOT_SFX, GARAGE_SPRING_SFX } from "./studio3Sfx";
import { STUDIO3_ROOMS } from "./studio3Rooms";
import { studioCopy } from "../studioCopy";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(HERE, "..", "..", "..", "..", "..", "public", "audio", "kid", "studio3-sfx", "manifest.json"), "utf8")) as { foley: Record<string, number> };

beforeEach(() => { h.lang = "en"; });

describe("Chaos Garage objects (G1)", () => {
  it("draws five to eight touchable objects on the plate, each named in the child's language", () => {
    expect(GARAGE_SPOTS.length).toBeGreaterThanOrEqual(5);
    expect(GARAGE_SPOTS.length).toBeLessThanOrEqual(8);
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = renderToStaticMarkup(<ChaosGarage onBack={() => undefined} />);
      const copy = studio3Copy(lang).garage;
      for (const s of GARAGE_SPOTS) {
        const tag = html.match(new RegExp(`<button[^>]*data-studio3-garage-spot="${s.key}"[^>]*>`))?.[0] ?? "";
        expect(tag, `${lang}/${s.key}`).toContain(`aria-label="${copy.spotNames[s.key]}"`);
        expect(tag).toContain("data-zone");
        expect(tag.includes("data-kid-material-sound")).toBe(Boolean(GARAGE_SPOT_SFX[s.key]));
      }
      expect(html).toMatch(/<button[^>]*data-kid-material-sound[^>]*data-studio3-wind/);
      // The objects sit inside the LTR picture (the picture never mirrors), not the HUD.
      expect(html).toMatch(/<div class="s3-garage__plate" dir="ltr">(?:(?!<\/div><\/div>).)*s3-garage__map/);
    }
  });

  it("every object has its own lines and name in EN and HE, with no digits", () => {
    for (const lang of ["en", "he"] as const) {
      const copy = studio3Copy(lang).garage;
      for (const s of GARAGE_SPOTS) {
        expect(copy.spotNames[s.key]?.trim(), `${lang}/${s.key}`).toBeTruthy();
        if (s.key !== "benchDrawer") expect(copy.spotLines[s.key].length, `${lang}/${s.key}`).toBeGreaterThan(0);
      }
      const lines = [...Object.values(copy.spotLines).flat(), ...Object.values(copy.drawer), ...Object.values(copy.spotNames)];
      for (const line of lines) expect(line, `${lang}: ${line}`).not.toMatch(/\d/);
    }
    expect(Object.keys(studio3Copy("he").garage.spotLines).sort()).toEqual(Object.keys(studio3Copy("en").garage.spotLines).sort());
  });

  it("objects stay on the picture and off the rover (x 26-52 %, foot 77 %)", () => {
    const rover = { x0: 26, x1: 52, y0: 46, y1: 77 };
    for (const s of GARAGE_SPOTS) {
      const r = { x0: s.x - s.w / 2, x1: s.x + s.w / 2, y0: s.y - s.h, y1: s.y };
      expect(r.x0 >= 0 && r.x1 <= 100 && r.y0 >= 0 && r.y1 <= 100, s.key).toBe(true);
      const overlaps = r.x0 < rover.x1 && r.x1 > rover.x0 && r.y0 < rover.y1 && r.y1 > rover.y0;
      expect(overlaps, `${s.key} overlaps the rover`).toBe(false);
    }
  });

  it("plays only clips the garage already loads, all in the manifest", () => {
    for (const [key, sfx] of Object.entries(GARAGE_SPOT_SFX)) {
      expect(GARAGE_SPOTS.some((s) => s.key === key), key).toBe(true);
      expect(manifest.foley[sfx], sfx).toBeTypeOf("number");
      expect(GARAGE_SFX).toContain(sfx);
      expect(["ratchet", "tumble", "boing"]).toContain(sfx);
    }
    expect(GARAGE_SFX).toContain(GARAGE_SPRING_SFX);
  });

  it("the bench drawer rattles, then gives a spare spring once, then only a sock", () => {
    expect(garageDrawerBeat(0)).toBe("rattle");
    expect(garageDrawerBeat(1)).toBe("spring");
    expect(garageDrawerBeat(2)).toBe("sock");
    expect(garageDrawerBeat(9)).toBe("sock");
  });
});

describe("Room Play line fits one line (KS3-H-1)", () => {
  it("every room activity's description is short (<= 35 characters, EN and HE)", () => {
    for (const lang of ["en", "he"] as const) {
      const titles = studioCopy(lang).activities;
      for (const [room, spots] of Object.entries(STUDIO3_ROOMS)) for (const s of spots) {
        if (s.target.kind !== "activity") continue;
        const line = titles[s.target.id]?.description ?? "";
        expect(line.length, `${lang} ${room}/${s.key}: "${line}"`).toBeLessThanOrEqual(35);
      }
    }
  });
});
