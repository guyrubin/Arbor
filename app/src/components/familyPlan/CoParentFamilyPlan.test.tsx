/**
 * H36 (Phase A) — the co-parent's single-task card, rendered statically with a
 * synthetic plan. A request shows one ask, the asker's note, "After yes, only
 * what you need" (the date's prep and its line), Yes / Can't this time; a date
 * they have shows Mark as done as its one filled button and "Hand it back"
 * under "If something changes". Nothing from the child's record is shown, and
 * no carer role exists (ADR 0005 is blocked on GD-9).
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { askAdult, createDate, markDone, takeIt, type FamilyPlanAdult } from "../../lib/familyPlan/model";
import { coParentDateView, type CoParentFamilyPlan as Plan } from "../../lib/familyPlan/coParentView";

vi.mock("../../lib/coParentApi", () => ({ coParentApi: {}, CoParentError: class extends Error {} }));
import CoParentFamilyPlan from "./CoParentFamilyPlan";
import { familyPlanCopy } from "./familyPlanCopy";

const ISO = "2026-11-16T08:00:00.000Z";
const owner: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.one@example.test" };
const co: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.two@example.test", grantId: "g1" };
const plan = (): Plan => {
  const asked = askAdult(createDate({ id: "visit", kind: "join", title: "Group visit", date: "2099-11-19", time: "10:00", origin: "message", sourceLine: "One parent joins each group.", prep: ["A hat and water"] }, owner.uid, ISO), owner.uid, co, "Can you take it?", ISO);
  const mine = takeIt(createDate({ id: "pick", kind: "event", title: "Early pickup", date: "2099-11-24", time: "13:00", origin: "manual", prep: ["Gate B"] }, owner.uid, ISO), co, ISO);
  const done = markDone(takeIt(createDate({ id: "old", kind: "event", title: "Library day", date: "2099-11-20", origin: "manual" }, owner.uid, ISO), co, ISO), co.uid, "2099-11-20T11:04:00.000Z");
  return { childName: "Alex Example", ownerEmail: owner.email!, dates: [asked, mine, done].map((d) => coParentDateView(d, co.uid)) };
};
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/\s+/g, " ");

describe("H36 — the co-parent's task card", () => {
  it.each(["en", "he"] as const)("%s: the ask, only what you need, the answers; the held date with done and hand back", (lang) => {
    const html = renderToStaticMarkup(<CoParentFamilyPlan grantId="g1" lang={lang} initial={plan()} />);
    const t = text(html);
    const c = familyPlanCopy[lang];
    expect(t).toContain(c.coCanYou);
    expect(t).toContain(c.coOnlyWhatYouNeed);
    expect(t).toContain("A hat and water");
    expect(t).toContain("Gate B");
    expect(t).toContain(c.coTakeIt);
    expect(t).toContain(c.coCant);
    expect(t).toContain(c.coHandBack);
    expect(t).toContain(c.coHandBackNote("Parent.one"));
    expect(t).toContain(c.coOnlyThis("Alex Example"));
    expect(html.split('data-testid="coparent-task"').length - 1).toBe(1);
    expect(html.split('data-testid="coparent-handback"').length - 1).toBe(1);
    // One filled button per card: the request's yes, the task's done.
    for (const card of html.split("<article").slice(1)) expect(card.split("btn primary").length - 1).toBe(1);
    // A done date says when, as a time, not a verdict.
    expect(t).toMatch(/(Done|בוצע) · \d{2}:\d{2}/);
    if (lang === "he") for (const en of [familyPlanCopy.en.coHandBack, familyPlanCopy.en.coOnlyWhatYouNeed]) expect(t).not.toContain(en);
  });
});
