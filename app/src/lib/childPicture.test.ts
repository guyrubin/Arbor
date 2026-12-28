/**
 * B-SHELL-27 — one face: the resolver order and the mounts that use it.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { asksForHero, childPicture } from "./childPicture";
import { todayLiveSource } from "../testTodaySource";

const read = (p: string) => fs.readFileSync(path.resolve(__dirname, p), "utf8");
const HERO = "https://storage.example/heroes/dylan.webp";

describe("B-SHELL-27 — resolver order: hero render → uploaded photo → initial", () => {
  it("comicAvatarUrl is the hero", () => {
    expect(childPicture({ name: "Dylan", comicAvatarUrl: HERO, photoUrl: "data:image/png;base64,AAA" })).toEqual({ kind: "hero", url: HERO, initial: "D" });
  });
  it("a photoUrl marked generated is the hero; an unmarked one is a photo — the same URL either way", () => {
    expect(childPicture({ name: "Dylan", photoUrl: HERO, avatar: { source: "descriptor" } })).toMatchObject({ kind: "hero", url: HERO });
    expect(childPicture({ name: "Dylan", photoUrl: HERO })).toMatchObject({ kind: "photo", url: HERO });
  });
  it("nothing usable → the initial (HE too)", () => {
    expect(childPicture({ name: "דילן" })).toEqual({ kind: "initial", url: null, initial: "ד" });
    expect(childPicture({ name: "Dylan", photoUrl: "javascript:alert(1)" }).kind).toBe("initial");
  });
  it("a child with a hero render never gets a create-hero prompt; only the initial asks", () => {
    expect(asksForHero({ name: "Dylan", photoUrl: HERO })).toBe(false);
    expect(asksForHero({ name: "Dylan", comicAvatarUrl: HERO })).toBe(false);
    expect(asksForHero({ name: "Dylan" })).toBe(true);
  });
});

describe("B-SHELL-27 — every mount reads the one resolver (the same URL everywhere)", () => {
  it("sidebar switcher, top-bar switcher, My Child, Stories and Today", () => {
    // B-SHELL-38: the sidebar card mounts the switcher itself (one identity line), so its picture IS the chip's.
    // B-SHELL-35 → H07: the desktop band (the scope chip) and the phone strip mount the one chip (AccountMenu).
    // polish 2 Dec (AB-Now-D): the desktop scope chip left the band for the scope line above the
    // page's title (Shell, desk composition only); it is still the one AccountMenu, mounted once.
    const shellSrc = read("../components/layout/Shell.tsx");
    expect(shellSrc).toMatch(/composition === "desk" && !pageDrawsScope\(activeTab\) && \(\s*<div className="shell-scope-line"[^>]*>\s*<AccountMenu placement="topbar" \/>/);
    expect(shellSrc.split('<AccountMenu placement="topbar" />')).toHaveLength(2);
    expect(read("../components/layout/Topbar.tsx")).not.toContain("<AccountMenu");
    expect(read("../components/layout/Shell.tsx")).toContain('<AccountMenu placement="strip" />');
    const top = read("../components/layout/AccountMenu.tsx");
    expect(top).toContain("photoURL={childPicture(activeChild).url}");
    expect(top).toContain("photoURL={childPicture(p).url}");
    expect(top).not.toMatch(/photoURL=\{[a-zA-Z]+\.photoUrl\}/);
    // v10: About's face and the Create-hero gate live in the child's tile.
    const profile = read("../components/about/AboutChildTile.tsx");
    expect(profile).toContain("{asksForHero(childProfile) && (");
    expect(profile).toContain("<Avatar name={childProfile.name} photoURL={picture.url} size={64} />"); // painted home, 28 Dec 2026: larger face
    expect(profile).not.toMatch(/<HeroAvatar size=\{56\}/);
    expect(read("../components/tabs/HeroJourneyTab.tsx")).toContain("{!kidMode && asksForHero(childProfile) && (");
    // Re-pin (F-NOW-1 now-heading-identity, 12 Oct): Now's heading carries no picture of the child,
    // so Today mounts no face at all - and never reads a raw photo.
    expect(todayLiveSource()).not.toMatch(/childPicture\(|<Avatar|photoUrl/);
    // Wave 2 (9 Oct): the My child identity line and the family glance rows were the last two raw reads.
    // v3 F-CHILD-1 RE-PIN: the brief drops the identity button from the
    // Milestones header (the About pill carries the child's details), so My
    // child draws no picture; the raw-read ban below still holds for it.
    expect(read("../hooks/useFamilyGlance.ts")).toContain("photoUrl: childPicture(p).url ?? undefined,");
    expect(read("../components/companion/ChildPortrait.tsx")).not.toMatch(/photoURL=\{childProfile\.photoUrl\}/);
  });
});
