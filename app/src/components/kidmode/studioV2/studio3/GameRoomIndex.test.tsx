import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GameRoomIndex, moveWithinPicker, ReturnToIndex, roomKeyIndex } from "./GameRoomIndex";
import { studio3Copy } from "./studio3Copy";

describe("All games room shortcuts", () => {
  it("moves in visual order in both directions and leaves Tab alone", () => {
    expect(roomKeyIndex("ArrowLeft", 0, 3, "en")).toBe(2);
    expect(roomKeyIndex("ArrowLeft", 0, 3, "he")).toBe(1);
    expect(roomKeyIndex("ArrowRight", 2, 3, "he")).toBe(1);
    expect(roomKeyIndex("ArrowRight", 2, 3, "en")).toBe(0);
    expect(roomKeyIndex("Home", 2, 3, "he")).toBe(0);
    expect(roomKeyIndex("End", 1, 3, "en")).toBe(2);
    expect(roomKeyIndex("Tab", 2, 3, "en")).toBeNull();
  });
  it("omits navigation for an empty or single-room selection", () => {
    expect(renderToStaticMarkup(<GameRoomIndex lang="en" sections={[]} />)).toBe("");
    expect(renderToStaticMarkup(<GameRoomIndex lang="he" sections={[{ room: "story" }]} />)).toBe("");
  });
  it.each(["he", "en"] as const)("uses only the offered rooms, in order, in %s", lang => {
    const html = renderToStaticMarkup(<GameRoomIndex lang={lang} sections={[{ room: "sound" }, { room: "story" }]} />);
    const { rooms } = studio3Copy(lang);
    expect(html).toContain(rooms.sound.title);
    expect(html).toContain(rooms.story.title);
    expect(html).not.toContain(rooms.toybox.title);
    expect([...html.matchAll(/aria-controls="([^"]+)"/g)].map(m => m[1])).toEqual(["s3-games-sound", "s3-games-story"]);
    expect(renderToStaticMarkup(<ReturnToIndex lang={lang} room="story" />)).toContain('aria-controls="s3-jump-story"');
    expect(html).toContain('id="s3-jump-story"');
  });
  it("scopes focus and scrolling to the current picker, tolerating a closed picker", () => {
    const target = { focus: vi.fn(), scrollIntoView: vi.fn() };
    const querySelector = vi.fn(() => target);
    const closest = vi.fn().mockReturnValueOnce({ querySelector }).mockReturnValue(null);
    const button = { closest } as unknown as HTMLButtonElement;
    moveWithinPicker(button, "s3-games-story");
    moveWithinPicker(button, "s3-games-story");
    expect(closest).toHaveBeenCalledWith(".s3-sheet");
    expect(querySelector).toHaveBeenCalledWith("#s3-games-story");
    expect(target.focus).toHaveBeenCalledTimes(1);
    expect(target.scrollIntoView).toHaveBeenCalledWith({ block: "start", inline: "nearest" });
  });
});
