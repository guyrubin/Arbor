import { describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement } from "react";
import FindPepChock from "./FindPepChock";
import { GameFinish } from "../../game/GameShell";

const h = vi.hoisted(() => ({ lang: "en", state: undefined as unknown, child: "a" }));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useState(init: () => unknown) {
    h.state ??= init();
    return [h.state, (next: unknown) => { h.state = next; }];
  },
}));
vi.mock("../../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: h.lang }) }));
vi.mock("../../../../context/ArborContext", () => ({ useArborOptional: () => ({ childProfile: { id: h.child } }) }));
vi.mock("../../audio/kidAudio", () => ({ kidSfx: vi.fn() }));
vi.mock("../../game/GameShell", () => ({ GameShell: () => null, GameFinish: () => null }));

type Props = {
  role?: string; children?: unknown; className?: string; disabled?: boolean; "aria-label"?: string;
  "data-trail"?: string; "data-hint"?: boolean; onClick?: () => void; onPlayAgain?: () => void;
};
function nodes(value: unknown): ReactElement<Props>[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!isValidElement<Props>(value)) return [];
  return [value, ...nodes(value.props.children)];
}
function draw() {
  const hunt = FindPepChock().type as () => ReactElement;
  const tree = nodes(hunt());
  const spots = tree.filter(n => n.props.className === "hunt-spot");
  const control = tree.find(n => n.type === "button" && n.props.className?.startsWith("studio-game-button"));
  return { status: tree.find(n => n.props.role === "status")?.props.children, spots, control, finish: tree.find(n => n.type === GameFinish) };
}

describe.each(['en','he'] as const)("Find Pep & Chock %s", lang => {
  it("finds Pep and Chock in every room before completion and can replay", () => {
    h.lang = lang;
    h.state = undefined;
    for (let count = 3; count <= 7; count++) {
      const { spots } = draw();
      const cue = count % 2 ? (lang === "he" ? "פפ" : "Pep") : (lang === "he" ? "צ'וק" : "Chock");
      expect(spots).toHaveLength(count);
      const target = spots.findIndex(s => s.props["aria-label"]?.includes(cue));
      expect(target).toBeGreaterThanOrEqual(0);
      const miss = (target + 1) % count;
      spots[miss].props.onClick!();
      expect(draw().spots[miss].props.disabled).toBe(true);
      if (count === 3) expect(draw().status).toContain(lang === "he" ? "צ'וק" : "Chock");
      if (count === 3) {
        draw().spots[(target + 2) % count].props.onClick!();
        expect(draw().spots.filter(s => s.props["data-trail"])).toHaveLength(1);
      }
      draw().control!.props.onClick!();
      expect(draw().spots.every(s => !s.props["data-trail"])).toBe(true);
      expect(draw().spots.every(s => !s.props["data-hint"])).toBe(true);
      draw().control!.props.onClick!();
      expect(draw().spots.filter(s => s.props["data-hint"])).toHaveLength(1);
      expect(draw().spots[target].props["data-hint"]).toBe(true);
      draw().spots[target].props.onClick!();
      expect(draw().finish).toBeUndefined();
      expect(draw().spots.every(s => s.props.disabled)).toBe(true);
      draw().control!.props.onClick!();
    }
    draw().finish!.props.onPlayAgain!();
    expect(draw().spots).toHaveLength(3);
    expect(draw().spots.every(s => !s.props.disabled && !s.props["data-hint"])).toBe(true);
  });
  it("keys the hunt to the active child", () => {
    h.child = "a"; expect(FindPepChock().key).toBe("a");
    h.child = "b"; expect(FindPepChock().key).toBe("b");
  });
});
