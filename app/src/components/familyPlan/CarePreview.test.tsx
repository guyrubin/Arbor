import { it, expect, vi } from "vitest";
import type { BehaviorLog } from "../../types";
import { careChoices, careDraft } from "./CarePreview";
vi.mock("../../context/ArborContext", () => ({}));
vi.mock("../../context/AuthContext", () => ({}));
const note = { id: "x", notes: "Waved", timestamp: "2026-12-22T12:00:00Z", photoAttachment: "PRIVATE" } as BehaviorLog;
it.each(["en", "he"] as const)("only current selected notes in both %s previews", lang => {
  const rows = careChoices([note, {...note, id: "y", notes: "PRIVATE"}, {...note, authorUid: "other"}, {...note, contentSource: "unverified"}, {...note, captureSource: "co_parent"}]);
  expect(rows).toHaveLength(2);
  const keys = [rows[0].key];
  expect(careDraft(rows, keys, "home", lang)).not.toEqual(careDraft(rows, keys, "visit", lang));
  for (const audience of ["home", "visit"] as const) {
    const text = careDraft(rows, keys, audience, lang).join(" ");
    expect(text).toContain("Waved");
    expect(text).not.toContain("PRIVATE");
    expect(careDraft(rows, [], audience, lang)).toEqual([]);
    expect(careDraft(careChoices([{...note, notes: "Changed"}]), keys, audience, lang)).toEqual([]);
  }
});
