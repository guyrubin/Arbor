/**
 * A2-03 review — the family plan names each date's OWN children (its childIds), never the
 * child picked in the switcher: the phone rows, the desk "For <child>" chip, the Ask sheet and
 * the carer's grant. Synthetic household (Dylan and Leni) only.
 */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { askAdult, createDate, type FamilyPlanAdult, type FamilyPlanDate } from "../../lib/familyPlan/model";
import { carerTaskView, carerUid } from "../../lib/familyPlan/carerView";
import { adultCounts, caughtCounts, clashes, datesInWindow, fortnight, lanes, openRequests, planCounts, planWindow, prepByDay, reminders } from "../../lib/familyPlan/week";
import type { FamilyPlanApi } from "../../hooks/useFamilyPlan";

const h = vi.hoisted(() => ({ lang: "en" as "en" | "he" }));
vi.mock("../../context/LanguageContext", async () => {
  const { translate } = await vi.importActual<typeof import("../../lib/i18n")>("../../lib/i18n");
  return { useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => translate(h.lang, k, v), uiLang: h.lang }) };
});
vi.mock("../../hooks/useChildCollection", () => ({ useChildCollection: () => ({ items: [], loaded: true, confirmed: true, error: false, upsert: async () => {}, remove: async () => {} }) }));
vi.mock("./FpDialog", () => ({ FpDialog: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div data-fp-dialog="">{children}</div> : null) }));

import { dateChildNames, dateChildren } from "./dateChildren";
import { NextTwoWeeksList } from "./NextTwoWeeksList";
import { FamilyWeek } from "./FamilyWeek";
import { AskSheet } from "./AskSheet";
import { familyPlanCopy } from "./familyPlanCopy";

const KIDS = [{ id: "dylan-demo", name: "Dylan Example" }, { id: "leni-demo", name: "Leni Example" }];
const NOW = new Date();
NOW.setHours(8, 0, 0, 0);
const ISO = NOW.toISOString();
const me: FamilyPlanAdult = { uid: "owner-1", role: "owner", email: "parent.one@example.test" };
const co: FamilyPlanAdult = { uid: "co-1", role: "co_parent", email: "parent.two@example.test", grantId: "g1" };
const day = (n: number) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const date = (id: string, title: string, n: number, childIds: string[]) => ({ ...createDate({ id, kind: "event", title, date: day(n), time: "10:00", origin: "manual" }, me.uid, ISO), childIds }) as FamilyPlanDate;

const SPEECH = date("speech", "Speech therapist", 2, ["dylan-demo"]);
const DENTIST = date("dentist", "Leni dentist", 3, ["leni-demo"]);
const PICNIC = date("picnic", "Family picnic", 4, []);

function plan(all: FamilyPlanDate[]): FamilyPlanApi {
  const w = planWindow(NOW);
  const dates = datesInWindow(all, w);
  const f = fortnight(all, w.today);
  const inside = [...f.needs, ...f.covered].map((r) => r.item);
  return {
    loaded: true, all, window: w, dates, counts: planCounts(dates), reminders: reminders(dates, NOW), openRequests: openRequests(dates), now: NOW,
    roster: { state: "ready", adults: [me, co], invited: [] }, me, lanes: lanes(dates, [me, co]),
    fortnight: f, fortnightLanes: lanes(inside.filter((d) => d.status === "open"), [me, co]), clash: clashes(inside), prepDays: prepByDay(inside, w.today),
    caught: caughtCounts(all, 0), carry: adultCounts(inside, [me, co]),
    receipt: null, dismissReceipt: () => {}, busy: false, error: false, clearError: () => {},
    addDates: async () => ({ added: 0, duplicates: 0 }), take: async () => true, ask: async () => true, change: async () => true, edit: async () => true,
    done: async () => true, cancel: async () => true, prep: async () => true, tickPrep: async () => {}, withdraw: async () => true,
    hold: async () => true, applyHeld: async () => true, keepBoth: async () => true,
    usual: {}, usualRecord: null, setUsual: async () => true,
  } as unknown as FamilyPlanApi;
}
const stamp = { module: (id: string) => ({ "data-module": id }), primary: (move: string) => ({ "data-primary-move": `family-plan-${move}` }) };
const identity = { meUid: me.uid, roster: [me, co], selfName: null, selfEmail: me.email ?? null };
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("A2-03 review · a date names its own children", () => {
  it("dateChildren: two or more children → the date's named children; a family date names none; one child → that child", () => {
    expect(dateChildren(SPEECH, KIDS).map((k) => k.id)).toEqual(["dylan-demo"]);
    expect(dateChildren({ childIds: ["leni-demo", "dylan-demo"] }, KIDS).map((k) => k.id)).toEqual(["dylan-demo", "leni-demo"]);
    expect(dateChildren(PICNIC, KIDS)).toEqual([]);
    expect(dateChildren({}, KIDS)).toEqual([]);
    expect(dateChildren(PICNIC, [KIDS[0]]).map((k) => k.id)).toEqual(["dylan-demo"]);
    expect(dateChildNames({ childIds: ["leni-demo", "dylan-demo"] }, KIDS, "en")).toBe("Dylan and Leni");
    expect(dateChildNames({ childIds: ["leni-demo", "dylan-demo"] }, [{ id: "dylan-demo", name: "דילן" }, { id: "leni-demo", name: "לני" }], "he")).toBe("דילן ולני");
  });

  it("phone rows name each date's child whichever child is in view; a family date names no child", () => {
    for (const active of KIDS) {
      const html = text(renderToStaticMarkup(
        <NextTwoWeeksList plan={plan([SPEECH, DENTIST, PICNIC])} lang="en" c={familyPlanCopy.en} childName={active.name} childId={active.id} kids={KIDS}
          onOpen={() => {}} onAsk={() => {}} onAddMessage={() => {}} onVisit={() => {}} identity={identity} stamp={stamp} />,
      ));
      expect(html, active.id).toMatch(/Speech therapist, 10:00 Dylan · /);
      expect(html, active.id).toMatch(/Leni dentist, 10:00 Leni · /);
      expect(html, active.id).not.toMatch(/Family picnic, 10:00 (Dylan|Leni) · /);
    }
  });

  it("the desk rail's \"For\" chip is the date's child, and a family date shows none", () => {
    const forOf = (rows: FamilyPlanDate[]) => renderToStaticMarkup(
      <FamilyWeek plan={plan(rows)} lang="en" c={familyPlanCopy.en} kids={KIDS} onOpen={() => {}} onAsk={() => {}} onAddMessage={() => {}} identity={identity} stamp={stamp} />,
    ).match(/class="fw-for"[^>]*>([\s\S]*?)<\/span>/)?.[1]?.replace(/<[^>]+>/g, "") ?? null;
    expect(forOf([DENTIST])).toBe(familyPlanCopy.en.forChild("Leni"));
    expect(forOf([SPEECH])).toBe(familyPlanCopy.en.forChild("Dylan"));
    expect(forOf([PICNIC])).toBeNull();
  });

  it("the Ask sheet shows the date's child, not the child in view; a family date shows no child", () => {
    const sheet = (item: FamilyPlanDate) => text(renderToStaticMarkup(
      <AskSheet item={item} plan={plan([SPEECH, DENTIST, PICNIC])} lang="en" c={familyPlanCopy.en} onClose={() => {}} onInvite={() => {}} childName="Dylan Example" childId="dylan-demo" kids={KIDS} />,
    ));
    expect(sheet(DENTIST)).toMatch(/ L Leni · /);
    expect(sheet(DENTIST)).not.toMatch(/Dylan/);
    expect(sheet(PICNIC)).not.toMatch(/Dylan|Leni/);
  });

  it("a carer grant filed under a child the date does not name never shows that child's name", () => {
    const grant = { id: "cg1", taskId: "dentist", childId: "dylan-demo", expiresAt: null, ownerEmail: "parent.one@example.test" };
    const asked = askAdult(DENTIST, me.uid, { uid: carerUid("cg1"), role: "carer", email: "sitter@example.test", grantId: "cg1" }, "", ISO);
    expect(carerTaskView(asked, grant, "Dylan Example")?.childFirstName).toBe("");
    expect(carerTaskView(asked, { ...grant, childId: "leni-demo" }, "Leni Example")?.childFirstName).toBe("Leni");
    // A family date (naming no child) keeps the grant's child, as before.
    expect(carerTaskView({ ...asked, childIds: [] }, grant, "Dylan Example")?.childFirstName).toBe("Dylan");
  });
});
