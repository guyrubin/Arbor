import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STUDIO_GAME_SELECTION, STUDIO_MAKER_IDS, studioActivity } from "./studioCatalog";
import { STUDIO_GAME_VOICES, studioGameVoice } from "./studioGameVoice";
import { STUDIO_NEXT_FLAG_KEY, STUDIO_NEXT_HOSTS, resetStudioNextFlagForTests } from "./studioNextFlag";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LANGS = ["en", "he"] as const;
/** Kid register: counts never, verdicts never (app/PRODUCT.md). */
const VERDICT = /good job|great job|well done|perfect|smart|clever|amazing|best|כל הכבוד|מצוין|מושלם|חכם/i;
/** Canon: Pep and Chock bark, Aya has her sounds. Only Sprout speaks in first person. */
const FIRST_PERSON = /\b(I|I'm|I'll|I've|me|my)\b|(^|[^֐-׿])(אני|שלי|איתי)(?![֐-׿])/;

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  resetStudioNextFlagForTests();
});
afterEach(() => { vi.unstubAllGlobals(); resetStudioNextFlagForTests(); });

describe("B-GAME-42 studio game voice", () => {
  it("gives every legacy menu game its own guide, three beats and a finish, in both languages", () => {
    localStorage.setItem(STUDIO_NEXT_FLAG_KEY, "0"); resetStudioNextFlagForTests();
    for (const id of STUDIO_GAME_SELECTION) for (const lang of LANGS) {
      const voice = studioGameVoice(id, lang, studioActivity(id)?.worldId);
      expect(STUDIO_GAME_VOICES.base[id], id).toBeDefined();
      expect(voice.beats, `${id} ${lang}`).toHaveLength(3);
      expect(voice.intro.length, `${id} ${lang}`).toBeGreaterThan(20);
      expect(voice.finish, `${id} ${lang}`).not.toMatch(/whole game|כל המשחק/);
    }
  });

  it("follows the next-games switch on the host tiles", () => {
    localStorage.setItem(STUDIO_NEXT_FLAG_KEY, "1"); resetStudioNextFlagForTests();
    for (const id of [...STUDIO_NEXT_HOSTS, "rhythm-garden" as const]) for (const lang of LANGS) {
      const voice = studioGameVoice(id, lang);
      expect(voice.finish).toBe(STUDIO_GAME_VOICES.next[id]![lang].finish);
      expect(voice.transfer, `${id} ${lang}`).toBeTruthy();
    }
    expect(studioGameVoice("puzzle", "en").guide).toBe("chock");
    expect(studioGameVoice("river-rescue", "en").guide).toBe("pep");
  });

  it("gives every maker a crew guide, its own finish and its carry-over line", () => {
    for (const id of STUDIO_MAKER_IDS) for (const lang of LANGS) {
      const voice = studioGameVoice(id, lang);
      expect(voice.guide, id).not.toBe("sprout");
      expect(voice.finish, `${id} ${lang}`).not.toMatch(/whole game|כל המשחק/);
      expect(voice.transfer, `${id} ${lang}`).toBeTruthy();
    }
  });

  it("keeps the kid register and the crew canon in every authored line", () => {
    for (const table of [STUDIO_GAME_VOICES.base, STUDIO_GAME_VOICES.next]) for (const [id, voice] of Object.entries(table)) for (const lang of LANGS) {
      const lines = voice![lang];
      const all = [lines.intro, lines.finish, lines.finishLine, ...lines.beats].join(" ");
      expect(all, `${id} ${lang}`).not.toMatch(VERDICT);
      if (voice!.guide !== "sprout") expect(all, `${id} ${lang}: an animal guide never speaks`).not.toMatch(FIRST_PERSON);
    }
  });

  it("ends every game and maker on its own line: no finish line repeats across unrelated games (KS3 E1)", () => {
    for (const next of ["1", "0"]) {
      localStorage.setItem(STUDIO_NEXT_FLAG_KEY, next); resetStudioNextFlagForTests();
      for (const lang of LANGS) {
        const seen = new Map<string, string>();
        for (const id of [...STUDIO_GAME_SELECTION, ...STUDIO_MAKER_IDS]) {
          const line = studioGameVoice(id, lang, studioActivity(id)?.worldId).finishLine;
          expect(line, `${id} ${lang}`).not.toMatch(/ears are straight up|האוזניים של איה זקופות/);
          expect(seen.get(line), `${id} repeats ${seen.get(line)} (${lang}, studioNext=${next})`).toBeUndefined();
          seen.set(line, id);
        }
      }
    }
    for (const lang of LANGS) for (const [id, line] of Object.entries(STUDIO_GAME_VOICES.makerFinish)) {
      expect(line[lang], `${id} ${lang}`).not.toMatch(VERDICT);
      expect(line[lang], `${id} ${lang}: an animal guide never speaks`).not.toMatch(FIRST_PERSON);
    }
  });

  it("carries the room's host into a game with no authored host; an authored host always wins", () => {
    expect(studioGameVoice("beat", "en", "studio", "pep").guide).toBe("pep");
    expect(studioGameVoice("beat", "he", "studio", "aya").name).toBe("איה");
    expect(studioGameVoice("beat", "en", "studio").guide).toBe("chock");
    expect(studioGameVoice("mend-bowl", "en", "studio", "aya").guide).toBe("chock");
    expect(studioGameVoice("sneak", "en", "playbank", "pep").guide).toBe("aya");
  });

  it("opens every authored game on ONE instruction line of eight words or fewer, EN and HE (KS3-I B2)", () => {
    for (const table of [STUDIO_GAME_VOICES.base, STUDIO_GAME_VOICES.next]) for (const [id, voice] of Object.entries(table)) for (const lang of LANGS) {
      const intro = voice![lang].intro;
      expect(intro.trim().split(/\s+/).length, `${id} ${lang}: ${intro}`).toBeLessThanOrEqual(8);
      expect(intro, `${id} ${lang}: one line`).not.toMatch(/[.!?]\s+\S/);
      expect(intro, `${id} ${lang}`).not.toMatch(/[0-9]/);
    }
  });

  it("the host belongs to the activity: opening guide, in-game friend and finish guide are one crew member (KS3-I B4)", () => {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    /** The crew a game's own source draws as its single friend (a literal, never a list). */
    const drawn = (file: string): string[] => {
      const src = readFileSync(path.join(dir, file), "utf8");
      return [...new Set([...src.matchAll(/<(?:BopFriend|HudCoach)\b[^>]*?\b(?:friend|who)=["']([a-z]+)["']/g)].map(m => m[1]))];
    };
    const games: { id: Parameters<typeof studioGameVoice>[0]; file: string; next: "0" | "1" }[] = [
      { id: "sound-explorer", file: "games/SoundExplorer.tsx", next: "0" },
      { id: "sound-explorer", file: "games/SoundExplorer.tsx", next: "1" },
      { id: "calm-builder", file: "games/CalmCorner.tsx", next: "0" },
      { id: "puzzle", file: "games/adventures/OopsButton.tsx", next: "1" },
      { id: "river-rescue", file: "games/adventures/RoverDelivery.tsx", next: "1" },
      { id: "windup-race", file: "games/makers/windupRace/WindupRace.tsx", next: "1" },
      { id: "clay-theatre", file: "games/makers/clayTheatre/ClayTheatre.tsx", next: "1" },
      { id: "season-dial", file: "games/makers/seasonDial/SeasonDial.tsx", next: "1" },
      { id: "maker-desk", file: "games/makers/makerDesk/MakerDesk.tsx", next: "1" },
      { id: "bottle-lab", file: "games/makers/bottleLab/BottleLab.tsx", next: "1" },
      { id: "stitch-garden", file: "games/makers/stitchGarden/StitchGarden.tsx", next: "1" },
    ];
    for (const game of games) {
      localStorage.setItem(STUDIO_NEXT_FLAG_KEY, game.next); resetStudioNextFlagForTests();
      const friends = drawn(game.file);
      expect(friends, `${game.id}: ${game.file} draws one friend`).toHaveLength(1);
      for (const lang of LANGS) for (const roomHost of [undefined, "pep", "aya", "chock"] as const) {
        // The opening and the finish read the same voice record, so its guide is both.
        const voice = studioGameVoice(game.id, lang, studioActivity(game.id)?.worldId, roomHost);
        expect(voice.guide, `${game.id} (${lang}, room host ${roomHost ?? "none"}, studioNext=${game.next})`).toBe(friends[0]);
      }
    }
  });
});
