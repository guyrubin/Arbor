/** KS3-H-3: under Kids Studio 3.0 the world pages' tiles show the child's own hero in each game's
 *  neutral picture, never the stock children's crew frame (cover-*-crew*). The legacy home
 *  (studio3 off) keeps the crew covers. Ice Age Friend's cover leaves Bebe out on such a tile. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ s3: true, next: true, lang: "en" as "en" | "he" }));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", age: 6, languages: ["English"] } }), useArborOptional: () => ({ childProfile: { id: "kid", age: 6, languages: ["English"] } }) }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, t: (k: string) => k }) }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "owner" } }) }));
vi.mock("../../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));
vi.mock("../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: [], loaded: true, isCurrent: () => true }) }));
vi.mock("./studioShell", () => ({ StudioSky: () => <div data-sky="" /> }));
vi.mock("./StudioPortrait", () => ({ StudioPortrait: () => null }));
vi.mock("../useChildLibraryBooks", () => ({ useChildLibraryBooks: () => [] }));
vi.mock("../LibraryBookCover", () => ({ LibraryBookCover: () => null }));
vi.mock("../../ui/ArborMascot", () => ({ ArborMascot: () => null }));
vi.mock("./StudioSprout", () => ({ StudioSprout: () => null }));
vi.mock("./StudioStage", () => ({ StudioCrewHost: () => null, StudioWorldPlate: () => null }));
vi.mock("./useStudioHero", () => ({ useStudioHero: () => ({ sheet: null, url: "/synthetic-portrait.png", name: "Noa" }) }));
vi.mock("./studio3/studio3Flag", () => ({ studio3FlagOn: () => h.s3 }));
vi.mock("./studioNextFlag", async (original) => ({ ...await original<typeof import("./studioNextFlag")>(), studioNextFlagOn: () => h.next }));

import { StudioWorld } from "./StudioWorld";
import IceAgeFriendCover from "./games/makers/iceAgeFriend/IceAgeFriendCover";
import { StudioTileHeroContext } from "./studioTileHero";
import { onGamePiecePointerDown } from "../game/gamePiece";
import type { StudioWorldId } from "./studioCatalog";

const WORLDS: readonly StudioWorldId[] = ["stories", "studio", "playbank", "feelings"];
const world = (worldId: StudioWorldId) => renderToStaticMarkup(<StudioWorld worldId={worldId} onActivity={() => {}} onBooks={() => {}} />);
/** Each game tile's markup, from its button to the next tile. */
const tiles = (html: string) => html.split(/(?=<button[^>]*data-studio-activity=")/).slice(1).map((part) => part.slice(0, part.indexOf("</button>")));

beforeEach(() => { h.s3 = true; h.next = true; h.lang = "en"; });
afterEach(() => { vi.restoreAllMocks(); });

describe("KS3-H-3: world-page tiles show the child's hero, not the stock children", () => {
  it("under 3.0, every world, next games on or off: no crew frame, and one hero per tile", () => {
    for (const next of [true, false]) for (const worldId of WORLDS) {
      h.next = next;
      const html = world(worldId);
      const shown = tiles(html);
      expect(shown.length, `${worldId} has tiles`).toBeGreaterThan(0);
      expect(html, `${worldId} next=${next}`).not.toMatch(/-crew\d?(?:-480)?\.webp/);
      for (const tile of shown) {
        expect(tile.match(/data-game-hero-source=/g) ?? [], tile.slice(0, 120)).toHaveLength(1);
        expect(tile).toContain("studio-activity-picture__hero");
      }
    }
  });
  it("the legacy home (3.0 off) keeps the crew covers and draws no hero over them", () => {
    h.s3 = false;
    const html = world("playbank");
    expect(html).toMatch(/-crew\d?(?:-480)?\.webp/);
    expect(html).not.toContain("studio-activity-picture__hero");
  });
  it("Ice Age Friend leaves Bebe out on a hero tile and keeps Pep; elsewhere both stay", () => {
    const plain = renderToStaticMarkup(<IceAgeFriendCover size="tile" />);
    expect(plain).toContain('data-cover-stock="bebe"');
    const onTile = renderToStaticMarkup(<StudioTileHeroContext.Provider value={true}><IceAgeFriendCover size="tile" /></StudioTileHeroContext.Provider>);
    expect(onTile).not.toContain('data-cover-stock="bebe"');
    expect(onTile).not.toMatch(/bebe/i);
    expect(onTile).toMatch(/pep/i);
    expect(renderToStaticMarkup(<IceAgeFriendCover size="card" hero />)).not.toContain('data-cover-stock="bebe"');
  });
});

describe("KS3-I C9: a world page answers a tap on any piece through the shared seam", () => {
  it("the page root carries onGamePiecePointerDown, like the 3.0 rooms and the garage", () => {
    // Every hook StudioWorld calls is mocked above, so it can be called as a plain function.
    const root = StudioWorld({ worldId: "playbank", onActivity: () => {}, onBooks: () => {} }) as React.ReactElement<{ onPointerDownCapture?: unknown; className?: string }>;
    expect(root.props.className).toContain("studio-v2--world");
    expect(root.props.onPointerDownCapture).toBe(onGamePiecePointerDown);
  });
});
