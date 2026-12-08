/** The Lost Tune inside the real Sound Workshop (Studio3Room, React's own prerender, which waits
 *  for the lazy mission chunk): the music box is drawn only for a child the mission fits (ages 5–8,
 *  the switch on) and only in the Sound Workshop; arriving from the valley's ask opens the room on
 *  the mission, with the beat tray put away and the room guide stepped back (one voice at a time).
 *  Synthetic children only. */
import { prerenderToNodeStream } from "react-dom/static";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he", months: 84 as number | null }));
const today = new Date().toISOString().slice(0, 10);
vi.mock("../../../game/useGameVoice", () => ({ useGameVoice: () => ({ speaking: false }) }));
vi.mock("../../../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: h.months === null ? { id: "kid", name: "Synthetic", languages: ["English"] } : { id: "kid", name: "Synthetic", ageMonths: h.months, ageMonthsAsOf: today, languages: ["English"] } }) }));
vi.mock("../../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, confirmed: true }) }));
vi.mock("../../../audio/kidAudio", () => ({ kidSfx: () => undefined, kidSay: () => 0, useKidReadAloudMuted: () => false, onKidHush: () => () => {} }));
vi.mock("../../../audio/kidMusic", () => ({ kidMusicPlay: () => undefined, kidMusicStop: () => undefined }));
vi.mock("../../../audio/kidSoundBank", () => ({ createKidSoundBank: () => ({ load: async () => undefined, dispose: () => undefined, unlock: () => undefined, play: () => false }) }));
vi.mock("../../useStudioHero", () => ({ useStudioHero: () => ({ name: null, sheet: null, url: null }) }));
vi.mock("../../studioCreations", async (original) => ({ ...await original<typeof import("../../studioCreations")>(), useConfirmedStudioCreations: () => ({ loaded: true, items: [] }) }));

import Studio3Room from "../../studio3/Studio3Room";
import { MISSIONS_FLAG_KEY, resetMissionsFlagForTests } from "../missionsFlag";
import { launchValleyMission, resetValleyForTests } from "../discover/valleyMissions";
import { bandCopy } from "./bandCopy";
import type { Studio3RoomId } from "../../../../../lib/studio3Art";

const noop = () => {};
const store = new Map<string, string>();
const ALL: Studio3RoomId[] = ["toybox", "story", "sound", "trail", "cozy"];
async function prerender(node: ReactNode): Promise<string> {
  const { prelude } = await prerenderToNodeStream(node);
  let html = "";
  for await (const chunk of prelude) html += chunk.toString();
  return html;
}
const room = (id: Studio3RoomId) => prerender(<Studio3Room room={id} onActivity={noop} onGarage={noop} onBooks={noop} valley={{ rooms: ALL, openRoom: noop }} />);

beforeEach(() => {
  h.lang = "en"; h.months = 84; store.clear(); resetMissionsFlagForTests(); resetValleyForTests();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => { vi.unstubAllGlobals(); resetMissionsFlagForTests(); resetValleyForTests(); });

describe("the music box in the Sound Workshop", () => {
  it("a six-to-eight-year-old finds it beside the room's own beat tray (EN and HE)", async () => {
    for (const lang of ["en", "he"] as const) {
      h.lang = lang;
      const html = await room("sound");
      expect(html).toContain("data-band-entry");
      expect(html).toContain(`aria-label="${bandCopy(lang).entry}"`);
      expect(html).toContain("data-beat-play");
      expect(html).not.toContain('data-band="');
    }
  });
  it("never for 9–10 or an unknown age, never with the switch off, never in another room", async () => {
    for (const m of [108, 120, null]) { h.months = m; expect(await room("sound")).not.toContain("data-band-entry"); }
    h.months = 84;
    for (const id of ["toybox", "story", "trail", "cozy"] as const) expect(await room(id)).not.toContain("data-band-entry");
    store.set(MISSIONS_FLAG_KEY, "0"); resetMissionsFlagForTests();
    expect(await room("sound")).not.toContain("data-band-entry");
  });
  it("arriving from the valley's ask opens the mission: the beat tray steps aside and the guide steps back", async () => {
    launchValleyMission("valley-band", "kid", noop);
    const html = await room("sound");
    expect(html).toContain('data-band="invite"');
    expect(html).toContain("data-band-close");
    expect(html).not.toContain("data-beat-play");
    expect(html).toContain("data-studio3-stepped-back");
  });
});
