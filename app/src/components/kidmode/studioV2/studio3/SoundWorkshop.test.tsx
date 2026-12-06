/** KS-06 Sound Workshop: the rendered beat tray and crew in the room, EN and HE. Synthetic child only. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", age: 6, muted: false }));
vi.mock("../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", name: "Noa", gender: "girl", age: h.age, birthDate: new Date(Date.UTC(2026 - h.age, 0, 1)).toISOString().slice(0, 10), languages: ["English"] } }) }));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => h.muted, onKidHush: () => () => {}, kidHush: () => undefined }));
vi.mock("../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));

import Studio3Room from "./Studio3Room";
import SoundWorkshop from "./SoundWorkshop";
import { soundWorkshopCopy } from "./soundWorkshopModel";

const noop = () => {};
const room = (r: "sound" | "trail" = "sound") => renderToStaticMarkup(<Studio3Room room={r} onActivity={noop} onGarage={noop} onBooks={noop} />);
const tray = (tempoOffered = false) => renderToStaticMarkup(<SoundWorkshop lang={h.lang} childId="kid" tempoOffered={tempoOffered} bank={{ current: null }} spotHit={null} onPlaying={noop} />);

beforeEach(() => { h.lang = "en"; h.age = 6; h.muted = false; });

describe("SoundWorkshop", () => {
  it("the Sound Workshop room carries the beat; other rooms do not", () => {
    const html = room();
    expect(html).toContain("data-s3-beat");
    expect(html).toContain("data-beat-crew");
    expect(html.match(/data-beat-pad="/g)).toHaveLength(24);
    expect(room("trail")).not.toContain("data-beat-pad");
  });

  it("24 toggle pads with aria-pressed and the board's labels, the opening beat on, stopped", () => {
    const html = tray();
    expect(html.match(/<button[^>]*data-beat-pad="[^"]+"[^>]*aria-pressed="(true|false)"/g)).toHaveLength(24);
    expect(html).toMatch(/data-beat-pad="star:0"[^>]*data-on="true"[^>]*aria-pressed="true"[^>]*aria-label="Star harp 1"/);
    expect(html).toMatch(/data-beat-pad="star:1"[^>]*aria-pressed="false"[^>]*aria-label="Star harp 2"/);
    expect(html).toContain('aria-label="Drum 8"');
    expect(html).not.toContain("data-col");
    expect(html).toMatch(/data-beat-play=""[^>]*aria-pressed="false"[^>]*>.*?Play</);
    expect(html).toContain("Mix it up");
  });

  it("three crew cards from orbit-instruments-v2, pictures only (no pointer, hidden from the reader)", () => {
    const html = tray();
    expect(html).toMatch(/class="s3-beat__crew" aria-hidden="true"/);
    for (const row of ["star", "chimes", "drum"]) expect(html).toContain(`data-beat-card="${row}"`);
  });

  it("tempo control only when offered (ages 5–8), with its three speeds", () => {
    expect(tray(false)).not.toContain("data-beat-tempo");
    const html = tray(true);
    expect(html.match(/data-beat-speed="/g)).toHaveLength(3);
    expect(html).toMatch(/aria-pressed="true" data-beat-speed="320"/);
    h.age = 3;
    expect(room()).not.toContain("data-beat-tempo");
    h.age = 6;
    expect(room()).toContain("data-beat-tempo");
    h.age = 10;
    expect(room()).not.toContain("data-beat-tempo");
  });

  it("Sound off: the chip says the pictures move instead", () => {
    expect(tray()).not.toContain("data-beat-sound-off");
    h.muted = true;
    expect(tray()).toContain(soundWorkshopCopy("en").soundOff);
  });

  it("no Keep my beat (no existing saved kind holds it, so no false save receipt)", () => {
    expect(tray(true)).not.toMatch(/Keep my beat|keep/i);
  });

  it("Hebrew: RTL tray, the board's Hebrew", () => {
    h.lang = "he";
    h.muted = true;
    const html = tray(true);
    expect(html).toMatch(/class="s3-tray s3-beat"[^>]*dir="rtl"/);
    expect(html).toContain('aria-label="נבל כוכב 1"');
    expect(html).toContain("לנגן");
    expect(html).toContain("לערבב");
    expect(html).toContain("בלי צליל · התמונות זזות");
  });
});
