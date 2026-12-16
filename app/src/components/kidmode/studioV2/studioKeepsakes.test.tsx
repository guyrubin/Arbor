import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ items: [] as any[], questConfirmed: true, lang: "en", current: true,
  library: [{ book: { id: "lib-synthetic-1", title: { en: "Our story", he: "הסיפור שלנו" }, replacesStory: "david-and-goliath" } }] }));
vi.mock("../../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: { id: "kid", age: 6, languages: ["English"] } }) }));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang, aiLang: h.lang }) }));
vi.mock("../rewards/useKidSouvenirs", () => ({ useKidSouvenirs: () => ({ items: h.items, loaded: true, isCurrent: () => h.current }) }));
vi.mock("../rewards/KidSouvenir", () => ({ KidFinishMoment: ({ refId }: { refId: string }) => <span data-finish={refId} />, KidSouvenirSticker: ({ refId }: { refId: string }) => <span data-earned={refId} /> }));
vi.mock("./StudioHome", () => ({ StudioPortrait: () => null, StudioSky: () => <div data-sky="" />, StudioPortalArt: () => <img alt="" src="neutral-library.webp" /> }));
// KS3-I A11: the shared sky now lives in the shared shell (C's studioShell).
vi.mock("./studioShell", async original => ({ ...await original<typeof import("./studioShell")>(), StudioSky: () => <div data-sky="" />, StudioPortalArt: () => <img alt="" src="neutral-library.webp" /> }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "owner" } }) }));
vi.mock("../../../hooks/useKidTheme", () => ({ useKidTheme: () => "film3d" }));
vi.mock("../useChildLibraryBooks", () => ({ useChildLibraryBooks: () => h.library }));
vi.mock("../LibraryBookCover", () => ({ LibraryBookCover: () => null }));
vi.mock("../../ui/ArborMascot", () => ({ ArborMascot: () => null }));
vi.mock("./studioProgress", async original => ({ ...await original<typeof import("./studioProgress")>(), useStudioQuestProgress: () => ({ steps: ["spot", "pillows", "lights", "pause"], choices: {}, completed: h.questConfirmed, confirmed: h.questConfirmed, loaded: true }) }));
vi.mock("./studioCreations", async original => ({ ...await original<typeof import("./studioCreations")>(), useStudioCreations: () => ({ items: [], loaded: true, isCurrent: () => true }) }));
import { StudioQuest } from "./StudioQuest";
import { StudioWorld } from "./StudioWorld";
import { souvenirToAward, souvenirStrip, QUEST_SOUVENIR_REF } from "../rewards/kidSouvenirs";
import { StudioCollection } from "./StudioCollection";
import { creationSaveState } from "./studioCreations";
import { readFileSync } from "node:fs";
import path from "node:path";
const render = (over: Partial<React.ComponentProps<typeof StudioCollection>> = {}) => renderToStaticMarkup(<StudioCollection onActivity={() => {}} onOpenBook={() => {}} onHome={() => {}} {...over} />);
describe("Sky collection shell", () => {
  it("shows only the actual owned puzzle keepsake and shared sky, without an inner Home control", () => {
    h.items = [{ id: "world:puzzle", kind: "world", refId: "puzzle", earnedAt: "2026-10-13T09:00:00Z" }];
    const html = render();
    expect(html).toContain('class="studio-v2 studio-keepsakes studio-keepsakes--collection"');
    expect(html).toContain("data-sky");
    expect(html.match(/data-earned=/g)).toHaveLength(1);
    expect(html).toContain('data-earned="puzzle"');
    expect(html).not.toContain("My sky");
    // KS3-I A6: no second books door and no title card; the heading is the page's one name.
    expect(html).not.toContain("My books");
    expect(html).not.toContain("data-studio-books");
    expect(html).not.toContain("studio-keepsakes__heading");
    expect(html).toMatch(/<h1 class="sr-only" data-studio-collection-title="">My creations<\/h1>/);
  });
  it("KS3-I A6: a book keepsake is a tappable cover that opens its own book", () => {
    h.items = [{ id: "book:lib-synthetic-1", kind: "book", refId: "lib-synthetic-1", earnedAt: "2026-10-13T09:00:00Z" }];
    const onOpenBook = vi.fn(), onActivity = vi.fn();
    const tree = StudioCollection({ onActivity, onOpenBook, onHome: vi.fn() });
    const card = nodes(tree).find(n => n.type === "button" && n.props["data-studio-keepsake"] === "book");
    expect(card).toBeDefined(); card.props.onClick();
    expect(onOpenBook).toHaveBeenCalledWith("lib-synthetic-1"); expect(onActivity).not.toHaveBeenCalled();
  });
  afterEach(() => { h.lang = "en"; h.current = true; });
  it("opens the right story reader and gives each book its own title, scene and focus target", () => {
    h.items = ["moses-and-pharaoh", "joseph-and-his-brothers", "jonah-and-the-great-fish"].map(
      id => souvenirToAward([], "book", id, new Date("2026-10-13"))!,
    );
    const props = { onOpenStory: vi.fn(), onOpenBook: vi.fn(), onActivity: vi.fn(), onHome: vi.fn() };
    const html = render(props);
    expect(html).toContain("Moses and Pharaoh");
    expect(html).toContain("Joseph and His Brothers");
    expect(html).toContain("Jonah and the Great Fish");
    expect(html).not.toContain("A story keepsake");
    const covers = [...html.matchAll(/class="studio-keepsakes__book"[^>]*>.*?<img [^>]*src="([^"]+)"/g)];
    expect(new Set(covers.map(c => c[1])).size).toBe(3);
    const card = nodes(StudioCollection(props)).find(n => n.props["data-kid-book"] === "moses-and-pharaoh");
    card.props.onClick();
    expect(props.onOpenStory).toHaveBeenCalledWith("moses-and-pharaoh");
    h.current = false;
    card.props.onClick();
    expect(props.onOpenStory).toHaveBeenCalledTimes(1);
    expect(props.onOpenBook).not.toHaveBeenCalled();
    h.lang = "he";
    expect(render(props)).toContain("משה ופרעה");
    expect(render(props)).toContain('dir="rtl"');
  });
  it("groups a replacement with its old edition on screen only and opens the available book", () => {
    h.items = ["david-and-goliath", "lib-synthetic-1"].map(id => souvenirToAward([], "book", id, new Date("2026-10-13"))!);
    const saved = JSON.stringify(h.items);
    const props = { onOpenStory: vi.fn(), onOpenBook: vi.fn(), onActivity: vi.fn(), onHome: vi.fn() };
    const html = render(props);
    expect(html).toContain('data-kid-library-book="lib-synthetic-1"');
    expect(html.match(/data-studio-keepsake="book"/g)).toHaveLength(1);
    expect(html).toContain("Our story");
    expect(html.indexOf('data-studio-shelf="found"')).toBeLessThan(html.indexOf('data-studio-shelf="made"'));
    nodes(StudioCollection(props)).find(n => n.props["data-kid-library-book"])!.props.onClick();
    expect(props.onOpenBook).toHaveBeenCalledWith("lib-synthetic-1");
    expect(props.onOpenStory).not.toHaveBeenCalled();
    expect(JSON.stringify(h.items)).toBe(saved);
  });
  it("groups unresolvable books in a noninteractive keepsake without exposing imported ids", () => {
    h.items = ["the-two-gifts", "unknown-private", "__proto__"].map(id => souvenirToAward([], "book", id, new Date("2026-10-13"))!);
    const html = render({ onOpenStory: vi.fn() });
    expect(html.match(/data-studio-unavailable/g)).toHaveLength(1);
    expect(html).toContain("Unavailable now");
    expect(html).not.toMatch(/unknown-private|__proto__|the-two-gifts|data-studio-keepsake="book"/);
    h.lang = "he";
    expect(render()).toContain("לא זמין כרגע");
  });
  it("opens a saveable maker in an allowed room, otherwise the independent bookshelf", () => {
    h.items = [];
    const first = (rooms: React.ComponentProps<typeof StudioCollection>["rooms"]) => render({ rooms, onBooks: vi.fn() });
    expect(first(["cozy"])).toContain('data-studio-keepsakes-make="stitch-garden"');
    expect(first(["toybox"])).toContain('data-studio-keepsakes-make="bottle-lab"');
    expect(first(["story"])).toContain('data-studio-keepsakes-make="books"');
    expect(first(["trail"])).not.toContain("chaos-garage");
    expect(render()).toContain('data-studio-keepsakes-make="home"');
  });
  it("keeps a souvenir visible without a shortcut into a closed room", () => {
    h.items = [{ id: "world:puzzle", kind: "world", refId: "puzzle", earnedAt: "2026-10-13T09:00:00Z" }];
    expect(render({ rooms: ["cozy"] })).toContain('data-earned="puzzle"');
    expect(render({ rooms: ["cozy"] })).not.toContain('data-studio-keepsake="world"');
    expect(render({ rooms: ["trail"] })).toContain('data-studio-keepsake="world"');
  });
  it("does not invent silhouettes or owned rows for an empty collection", () => { h.items = []; expect(render()).not.toContain("data-earned"); });
  it("KS-09: an empty collection shows ONE empty state (the first page), not a lede and two empty shelves", () => {
    h.items = [];
    const html = render({ rooms: ["cozy"] });
    expect(html).toContain("data-studio-keepsakes-first");
    expect(html).not.toContain("studio-keepsakes__lede");
    expect(html).not.toContain("data-studio-shelf");
    expect(html).not.toContain("studio-keepsakes__shelf-empty");
  });
  it("KS-09: once a shelf holds something both shelves show, each on its panel, and the empty one says what waits there", () => {
    h.items = [{ id: "world:puzzle", kind: "world", refId: "puzzle", earnedAt: "2026-10-13T09:00:00Z" }];
    const html = render();
    expect(html).toContain('data-studio-shelf="made"');
    expect(html).toContain('data-studio-shelf="found"');
    expect(html).toContain("studio-keepsakes__shelf-empty");
    expect(html).not.toContain("data-studio-keepsakes-first");
  });
});

describe("KS-09 save chips speak for their own card", () => {
  const ok = { loaded: true, confirmed: true, error: null };
  it("its own write wins; another kind's pending write does not turn it back to Saving", () => {
    expect(creationSaveState("saving", ok, false)).toBe("saving");
    expect(creationSaveState("failed", ok, false)).toBe("failed");
    expect(creationSaveState(undefined, ok, false)).toBe("saved");
    // the store is unconfirmed only because ANOTHER card's write is pending
    expect(creationSaveState(undefined, { ...ok, confirmed: false }, true)).toBe("saved");
    expect(creationSaveState(undefined, { ...ok, confirmed: false }, false)).toBe("saving");
    expect(creationSaveState(undefined, { ...ok, error: new Error("x") }, false)).toBe("failed");
    expect(creationSaveState(undefined, { loaded: false, confirmed: false, error: null }, false)).toBe("saving");
  });
  it("the chip is a plain label, not one live region per card", () => {
    const src = readFileSync(path.join(__dirname, "StudioCreationResult.tsx"), "utf8");
    const chip = src.slice(src.indexOf('className="studio-keepsakes__chip"'), src.indexOf("</span>", src.indexOf('className="studio-keepsakes__chip"')));
    expect(chip).not.toContain('role="status"');
    expect(src).toContain("saveOf(item.creation.kind)");
  });
});

function nodes(value: any): any[] { return Array.isArray(value) ? value.flatMap(nodes) : value && typeof value === "object" ? [value, ...nodes(value.props?.children)] : []; }
describe("quest is a distinct completion", () => {
  afterEach(() => { h.questConfirmed = true; });
  it("does not award a finish for unconfirmed cached checkpoints", () => {
    h.questConfirmed = false;
    const html = renderToStaticMarkup(<StudioQuest onHome={() => {}} />);
    expect(html).toContain("Checking that your corner was kept.");
    expect(html).not.toContain('data-finish="kid-quest"');
    expect(html).not.toContain('data-done="true"');
  });
  it("awards the quest reference, preserves it in collection, and leaves Calm Builder unearned", () => {
    const quest = souvenirToAward([], "world", QUEST_SOUVENIR_REF, new Date("2026-10-13"))!;
    expect(quest.refId).not.toBe("calm-builder");
    expect(souvenirStrip([quest])).toEqual([quest]);
    h.items = [quest];
    expect(renderToStaticMarkup(<StudioQuest onHome={() => {}} />)).toContain('data-finish="kid-quest"');
    const world = renderToStaticMarkup(<StudioWorld worldId="feelings" onActivity={() => {}} onBooks={() => {}} />);
    expect(world).toContain('data-kept="false"');
    expect(world).not.toContain('data-kept="true"');
    expect(souvenirToAward([quest], "world", "calm-builder", new Date())).not.toBeNull();
  });
  it("opens the optional quest from its correctly named collection card, never the game", () => {
    h.items = [souvenirToAward([], "world", QUEST_SOUVENIR_REF, new Date())!];
    const onQuest = vi.fn(), onActivity = vi.fn(), onBooks = vi.fn();
    const tree = StudioCollection({ onQuest, onActivity, onOpenBook: onBooks, onHome: vi.fn() });
    const card = nodes(tree).find(n => n.type === "button" && nodes(n.props.children).some(c => c.type === "span" && c.props.children === "A cozy corner"));
    expect(card).toBeDefined(); card.props.onClick();
    expect(onQuest).toHaveBeenCalledTimes(1); expect(onActivity).not.toHaveBeenCalled(); expect(onBooks).not.toHaveBeenCalled();
    expect(render()).toContain("A cozy corner");
  });
});
