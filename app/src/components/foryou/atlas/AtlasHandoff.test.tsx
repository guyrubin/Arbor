import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todayActionId, type ActionLoopEntry } from "../../../actionLoop/model";
import { learnCardById } from "../../../learn/learnCards";
import { practiceDoseId } from "../../../lib/practice/choosePractice";
import { requestPracticeGuide, takePracticeGuideRequest } from "../../../lib/practice/guideRequest";
import type { ChildProfile, MemoryReviewItem } from "../../../types";
import { areaNotes, learnSlot, resolveNote } from "./atlasHandoffModel";
import { relatedPractice } from "./atlasPractice";
import { AtlasHandoff } from "./AtlasHandoff";
import { handoffCopy } from "./atlasHandoffCopy";

const now = new Date(2026, 11, 13, 12);
const child = { id: "fixture", name: "Sam", birthDate: "2024-06-01" } as ChildProfile;
const read = learnCardById("reading-aloud", now)!;
const row: ActionLoopEntry = {
  id: todayActionId(child.id, now), source: "learn-read", capacity: "tiny",
  acceptedAt: now.toISOString(), status: "accepted", recommendation: "Other wording", learnCardId: read.id,
};
const note: MemoryReviewItem = {
  childId: child.id, memoryId: "private-test-id", latestEventId: "v1", status: "approved",
  source: "test", retention: "test", fact: "Test-only selected note", createdAt: now.toISOString(), domains: ["talking"],
};
const h = vi.hoisted(() => ({ write: vi.fn(), seed: vi.fn(), track: vi.fn(), refresh: vi.fn(), confirmed: true, rows: [] as ActionLoopEntry[] }));
vi.mock("../../../context/ArborContext", () => ({
  useArbor: () => ({ childProfile: child, actionLoop: h.rows, actionLoopConfirmed: h.confirmed, commitLearnAction: h.write,
    milestones: [], milestonesConfirmed: true, memoryReviewItems: [note], memoryReviewLoaded: true,
    refreshMemoryReview: h.refresh, seedCoach: h.seed }),
}));
vi.mock("../../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: "en" }) }));
vi.mock("../../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], confirmed: true }) }));
vi.mock("../../../lib/analytics", () => ({ track: h.track }));
vi.mock("../../companion/useNowClock", () => ({ useNowClock: () => now }));
const render = (lang: "en" | "he") => renderToStaticMarkup(
  <AtlasHandoff lang={lang} name={child.name} area="talking" slash={s => s} card={read} remember={() => {}} />,
);
afterEach(() => { h.rows = []; h.confirmed = true; vi.clearAllMocks(); });

describe("Atlas preview and the selected Learn step", () => {
  it.each(["en", "he"] as const)("keeps %s browse private and read-only, with separate actions", lang => {
    const html = render(lang);
    expect(html).toContain(handoffCopy[lang].preview);
    expect(html).toContain(child.name);
    for (const id of ["atlas-use-note", "atlas-add-today", "atlas-open-practice", "atlas-ask-read"]) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(html).not.toContain(note.fact);
    expect(html).not.toContain(note.memoryId);
    for (const fn of [h.write, h.seed, h.track, h.refresh]) expect(fn).not.toHaveBeenCalled();
  });

  it("uses active card identity across locales, not wording or history", () => {
    h.rows = [row];
    expect(render("he")).not.toContain("atlas-add-today");
    expect(render("en")).toContain("atlas-view-today");
    h.rows = [{ ...row, learnCardId: "other-card", recommendation: read.tryToday.en }];
    expect(render("en")).toContain(handoffCopy.en.compare);
    expect(render("en")).not.toContain("atlas-replace-today");
    const past = new Date(2026, 11, 12);
    for (const inactive of [
      { ...row, id: todayActionId(child.id, past) }, { ...row, id: todayActionId("other", now) },
      { ...row, status: "completed" as const }, { ...row, status: "superseded" as const },
    ]) expect(learnSlot([inactive], true, child.id, now, read.id).kind).toBe("empty");
  });

  it.each(["en", "he"] as const)("replaces the preview with one confirmed step in %s", lang => {
    h.rows = [row];
    const html = render(lang);
    expect(html).toContain(handoffCopy[lang].current);
    expect(html).not.toContain(handoffCopy[lang].preview + " ·");
    expect(html.match(/data-state="ack"/g)).toHaveLength(1);
    expect(html).toContain("atlas-view-today");
    expect(html).not.toContain("atlas-add-today");
    h.confirmed = false;
    expect(render(lang)).not.toContain('data-state="ack"');
  });

  it("offers View Today for uncertain, duplicate and unsupported legacy steps", () => {
    h.confirmed = false;
    expect(render("en")).toContain("atlas-view-today");
    expect(render("en")).not.toContain("atlas-add-today");
    expect(render("en")).not.toContain("atlas-open-practice");
    h.confirmed = true;
    for (const rows of [[{ ...row, learnCardId: undefined }], [row, { ...row, id: row.id + ".2" }]]) {
      h.rows = rows;
      expect(render("he")).toContain("atlas-view-today");
      expect(render("he")).not.toContain("atlas-add-today");
    }
  });
});

describe("Atlas private note and practice eligibility", () => {
  it("requires the same child's approved, tagged and still current note revision", () => {
    const valid = (item: MemoryReviewItem) => resolveNote(areaNotes([item], child.id, "talking"), note);
    expect(valid(note)).toBe(note);
    for (const change of [{ childId: "other" }, { domains: ["hands"] }, { domains: undefined }, { latestEventId: "v2" },
      { status: "pending" as const }, { status: "deleted" as const }, { status: "rejected" as const }]) {
      expect(valid({ ...note, ...change })).toBeFalsy();
    }
    expect(resolveNote(areaNotes(undefined, child.id, "talking"), note)).toBeFalsy();
  });

  it("requires an explicit, age-eligible practice and preserves an answered day", () => {
    const practice = relatedPractice(read.id, child, [], [], [], now);
    expect(practice?.id).toMatch(/^pr-words-/);
    expect(relatedPractice("unknown", child, [], [], [], now)).toBeUndefined();
    expect(relatedPractice("questions-that-open", child, [], [], [], now)).toBeUndefined();
    expect(relatedPractice(read.id, { ...child, birthDate: "2026-10-01" }, [], [], [], now)).toBeUndefined();
    for (const outcome of [undefined, "not_today"] as const) {
      const dose = { ...row, id: practiceDoseId(child.id, now), source: "practice" as const, status: "completed" as const, outcome };
      expect(relatedPractice(read.id, child, [], [dose], [], now)).toBeUndefined();
    }
  });

  it("consumes a guide at most once and rejects the wrong child, practice, expiry or day", () => {
    const request = () => requestPracticeGuide(child.id, "linked", now);
    const consume = () => takePracticeGuideRequest(child.id, "linked", now);
    request();
    expect(consume()).toBe(true);
    expect(consume()).toBe(false);
    request();
    expect(takePracticeGuideRequest("other", "linked", now)).toBe(false);
    expect(consume()).toBe(false);
    request();
    expect(takePracticeGuideRequest(child.id, "unknown", now)).toBe(false);
    request();
    expect(takePracticeGuideRequest(child.id, "linked", new Date(now.getTime() + 60_000))).toBe(false);
    requestPracticeGuide(child.id, "linked", new Date(2026, 11, 13, 23, 59, 59));
    expect(takePracticeGuideRequest(child.id, "linked", new Date(2026, 11, 14))).toBe(false);
  });
});
