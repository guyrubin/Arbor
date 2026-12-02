/**
 * H24 (KS-Studio §4) — the parent's exit line after a Kids Studio session:
 * "Story Quest, 2 stories · Hero Pose, 1 round", the finished book's title and
 * its ask-after, then tomorrow's world. Counts only; nothing when nothing was played.
 */
import { describe, expect, it } from "vitest";
import { translate } from "../../lib/i18n";
import { withChildSignals } from "../../lib/i18nElevation/childsignals";
import { kidsStudioRecapLine } from "./KidExitRecap";

const line = (lang: "en" | "he", played: Record<string, number>, book: { title: string; question: string } | null = null) => {
  const t = (k: string, v?: Record<string, string | number>) => translate(lang, k, v);
  return kidsStudioRecapLine({ session: { worlds: ["adventures", "pose", "beat"], played }, t, tt: withChildSignals(t, lang === "he"), lang, firstName: "Dylan", heroCount: 0, book });
};

describe("H24 · the Kids Studio recap", () => {
  it("EN: per-world counts, the book and its ask-after, tomorrow's world", () => {
    const l = line("en", { adventures: 2, pose: 1 }, { title: "Five Smooth Stones", question: "When did you feel small today?" })!;
    expect(l).toContain("Story Quest, 2 stories · Hero Pose, 1 round");
    expect(l).toContain("read Five Smooth Stones");
    expect(l).toContain("Ask about it: When did you feel small today?");
    expect(l.endsWith("Tomorrow: Beat Keeper")).toBe(true);
    expect(l).not.toMatch(/score|%|star|level|right|wrong/i);
  });
  it("HE: the same line in Hebrew", () => {
    const l = line("he", { adventures: 2 })!;
    expect(l).toContain("מסע הסיפור, 2 סיפורים");
    expect(l).toContain("למחר: תנוחת הגיבור");
  });
  it("nothing played: no line (no empty toast)", () => {
    expect(line("en", {})).toBeNull();
  });
});
