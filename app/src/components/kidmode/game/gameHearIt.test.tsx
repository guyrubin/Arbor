/** KS3-I B1 guard: every full-bleed GameShell has exactly ONE hear-it. The
 * makers' and Calm Corner's is the shell's own (KidHearItButton in the HUD
 * coach's row, fed by the hearIt each game publishes to kidChrome); an
 * adventure replays through its own heading button and draws no HUD coach.
 * Rendered with react-dom/server (no jsdom in this repo). */
import { renderToStaticMarkup } from "react-dom/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/kidModeGate", () => ({ isKidModeActive: () => true, subscribeKidMode: () => () => {} }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: "en", aiLang: "en", t: (k: string) => k }) }));
vi.mock("../../../context/ArborContext", () => ({ useArborOptional: () => ({ childProfile: { id: "c1" } }), useArbor: () => ({ childProfile: { id: "c1" } }) }));
vi.mock("../../../lib/voice", () => ({ speakText: vi.fn(), stopVoice: vi.fn(), voiceSupported: () => true, voiceState: () => ({ speaking: false, engine: "basic" }), isActive: () => false, subscribeVoice: () => () => {} }));

import { GameShell } from "./GameShell";
import { setKidHearIt } from "../kidChrome";
import { HudCoach } from "../studioV2/games/makers/play/PlayHud";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KIDMODE = path.join(__dirname, "..");
afterEach(() => setKidHearIt(null));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [full] : [];
  });
}

describe("one hear-it per full-bleed game (KS3-I B1)", () => {
  it("a maker's shell renders exactly one hear-it, in the HUD coach's row, replaying the published hearIt", () => {
    setKidHearIt({ text: "Mend the bowl.", lang: "en" });
    const html = renderToStaticMarkup(<GameShell fullBleed worldId="mend-bowl" title="Mend Bowl" instruction="Mend the bowl."><HudCoach who="chock" mood="idle" line="Every piece has its place." /></GameShell>);
    expect(html.match(/data-kid-hear-it=""/g)).toHaveLength(1);
    expect(html).toMatch(/class="play-coach"[\s\S]*data-kid-hear-it=""/);
    expect(html).toMatch(/data-kid-hear-it=""[^>]*min-inline-size:var\(--kid-touch, 44px\)/);
  });
  it("outside a full-bleed shell the coach draws none (a game opening, a 2.0 shell with its instruction bubble)", () => {
    setKidHearIt({ text: "Mend the bowl.", lang: "en" });
    expect(renderToStaticMarkup(<HudCoach who="chock" mood="idle" line="Hi." />)).not.toContain("data-kid-hear-it");
    const bubble = renderToStaticMarkup(<GameShell worldId="memory" title="Memory" instruction="Find the pairs."><HudCoach who="pep" mood="idle" line="Hi." /></GameShell>);
    expect(bubble.match(/data-kid-hear-it=""/g)).toHaveLength(1);
  });
  it("every full-bleed game source has exactly one replay: the shell's (via its HUD coach) or its own heading button", () => {
    const files = sources(KIDMODE).filter((file) => /<GameShell\b[^>]*\bfullBleed\b/.test(readFileSync(file, "utf8")));
    expect(files.length).toBeGreaterThan(15);
    for (const file of files) {
      const src = readFileSync(file, "utf8"), name = path.relative(KIDMODE, file);
      const shellHear = /<HudCoach\b/.test(src);
      const ownHear = /<AdventureHeading\b[^>]*\bonHear=|className="adventure-hear"/.test(src);
      const speaks = /<GameShell\b[^>]*\b(hearIt|instruction)=/.test(src);
      if (!speaks) { expect(shellHear || ownHear, `${name}: nothing to hear, no hear-it`).toBe(false); continue; }
      expect(Number(shellHear) + Number(ownHear), `${name}: exactly one hear-it`).toBe(1);
    }
  });
  it("useKidHearIt has a consumer that a full-bleed game reaches (KidHearItButton in the HUD coach)", () => {
    const hud = readFileSync(path.join(KIDMODE, "studioV2/games/makers/play/PlayHud.tsx"), "utf8");
    expect(hud).toMatch(/hearSlot && <KidHearItButton/);
    expect(readFileSync(path.join(KIDMODE, "kidReadAloud.tsx"), "utf8")).toMatch(/const hearIt = useKidHearIt\(\);/);
    expect(readFileSync(path.join(__dirname, "GameShell.tsx"), "utf8")).toMatch(/<GameHearItSlot\.Provider value=\{true\}>\s*<div data-game-shell=\{worldId\}[^>]*data-full-bleed=""/);
  });
});
