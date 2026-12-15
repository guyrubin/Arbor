import { describe, expect, it, vi } from "vitest";
import { buildApprovedCatalog, MAX_MODEL_IDS, MAX_SELECTIONS, selectApproved, type ApprovedCatalog } from "./approvedSelector";
import { HARD_MOMENT_PILOT } from "../content/pilotRelease";
import { PILOT_BETA_UNTIL } from "../content/pilotWindow";
import { PRACTICES, type Practice } from "../content/practices";
import { bandForAgeMonths } from "../lib/milestoneData";

// Load the pilot catalogue in-window, then verify eligibility at request time.
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 11, 1) }); });
vi.useRealTimers();

// Synthetic context only: a 4-year-old, inside the pilot window.
const NOW = new Date("2026-12-01T10:00:00.000Z");
const AGE = 48;
const catalog = (over: Partial<Parameters<typeof buildApprovedCatalog>[0]> = {}, sources?: Parameters<typeof buildApprovedCatalog>[1]): ApprovedCatalog =>
  buildApprovedCatalog({ ageMonths: AGE, locale: "en", now: NOW, ...over }, sources);

const base = PRACTICES.find((p) => bandForAgeMonths(p.ageMonths).label === bandForAgeMonths(AGE).label)!;
const approvedPractice: Practice = {
  ...base,
  id: "pr-synthetic-approved",
  reviewStatus: "approved",
  review: { reviewedBy: "Synthetic Reviewer", reviewedAt: "2026-11-01T00:00:00.000Z", reviewDueAt: "2027-11-01T00:00:00.000Z" },
};
const expiredPractice: Practice = { ...approvedPractice, id: "pr-synthetic-expired", review: { ...approvedPractice.review!, reviewDueAt: "2026-11-30T00:00:00.000Z" } };
const draftPractice: Practice = { ...base, id: "pr-synthetic-draft" };
const babyPractice: Practice = { ...approvedPractice, id: "pr-synthetic-baby", ageMonths: 6 };
const practices = [approvedPractice, expiredPractice, draftPractice, babyPractice];

describe("AI-01 selectApproved — the model picks ids, app code builds the link", () => {
  it("returns a pilot-window, age-fit guide with an app-built href and exactly four fields", () => {
    const [pick] = selectApproved(["tantrum"], catalog());
    expect(pick).toEqual({ id: "tantrum", kind: "hard-moment", title: expect.any(Object), href: "#/behaviors" });
    expect(Object.keys(pick).sort()).toEqual(["href", "id", "kind", "title"]);
    expect(Object.isFrozen(pick)).toBe(true);
  });

  it("builds a practice href from the catalog item (shelf), never from model text", () => {
    const picks = selectApproved({ ids: ["pr-synthetic-approved"] }, catalog({}, { practices }));
    expect(picks).toEqual([{ id: "pr-synthetic-approved", kind: "practice", title: approvedPractice.do, href: `#/journal?shelf=${approvedPractice.shelf}` }]);
  });

  it("drops unknown ids", () => {
    expect(selectApproved(["not-a-card", "tantrum-v2", "TANTRUM"], catalog())).toEqual([]);
  });

  it("drops model-written URLs, hashes and script links", () => {
    const hostile = [
      "https://evil.example/tantrum",
      "//evil.example",
      "#/admin",
      "#/behaviors?card=tantrum",
      "/admin",
      "javascript:alert(1)",
      "JavaScript:void(0)",
      "data:text/html,<script>alert(1)</script>",
      "tantrum#/admin",
      "tantrum?next=https://evil.example",
      "tantrum javascript:alert(1)",
      "../admin",
    ];
    expect(selectApproved(hostile, catalog())).toEqual([]);
  });

  it("never lifts an id out of a prompt-injected action object; extra fields never survive", () => {
    const injected = [
      { id: "tantrum", href: "#/admin", action: "delete_child", payload: { all: true } },
      { type: "action", name: "navigate", url: "javascript:alert(1)" },
    ];
    expect(selectApproved(injected, catalog())).toEqual([]);
    expect(selectApproved({ ids: injected, action: { type: "open", href: "#/admin" } }, catalog())).toEqual([]);
    // A bare id alongside an injected object: the id survives, the object's fields do not.
    const [pick] = selectApproved({ ids: [injected[0], "bedtime"], href: "#/admin" }, catalog());
    expect(pick.href).toBe("#/behaviors");
    expect(pick).not.toHaveProperty("action");
    expect(pick).not.toHaveProperty("payload");
  });

  it("drops non-list shapes, non-strings and prototype keys", () => {
    expect(selectApproved("tantrum", catalog())).toEqual([]);
    expect(selectApproved(null, catalog())).toEqual([]);
    expect(selectApproved({ id: "tantrum" }, catalog())).toEqual([]);
    expect(selectApproved([42, null, true, ["tantrum"], "constructor", "__proto__", "hasOwnProperty"], catalog())).toEqual([]);
  });

  it("drops items whose pilot window has expired", () => {
    const after = new Date(new Date(PILOT_BETA_UNTIL).getTime() + 1000);
    expect(selectApproved(["tantrum", "bedtime"], catalog({ now: after }))).toEqual([]);
  });

  it("drops withdrawn guides", () => {
    const release = { ...HARD_MOMENT_PILOT, withdrawnIds: ["tantrum"] };
    expect(selectApproved(["tantrum"], catalog({ release }))).toEqual([]);
    expect(selectApproved(["bedtime"], catalog({ release })).map((p) => p.id)).toEqual(["bedtime"]);
  });

  it("drops expired, draft and wrong-age practices", () => {
    const c = catalog({}, { practices });
    expect(selectApproved(["pr-synthetic-expired", "pr-synthetic-draft", "pr-synthetic-baby"], c)).toEqual([]);
  });

  it("drops wrong-age guides and fails closed on unknown age", () => {
    // t-biting is the toddler set (12–36 m): not for a 4-year-old.
    expect(selectApproved(["t-biting"], catalog())).toEqual([]);
    expect(selectApproved(["tantrum"], catalog({ ageMonths: null }))).toEqual([]);
    expect(selectApproved(["pr-synthetic-approved"], catalog({ ageMonths: undefined }, { practices }))).toEqual([]);
  });

  it("caps an oversized list: reads at most MAX_MODEL_IDS entries and returns at most MAX_SELECTIONS", () => {
    const flood = [...Array.from({ length: MAX_MODEL_IDS }, (_, i) => `junk-${i}`), "tantrum"];
    expect(selectApproved(flood, catalog())).toEqual([]);
    const many = ["tantrum", "tantrum", "bedtime", "refusal", "hitting", "separation"];
    const picks = selectApproved(many, catalog());
    expect(picks.map((p) => p.id)).toEqual(["tantrum", "bedtime", "refusal"]);
    expect(picks.length).toBe(MAX_SELECTIONS);
    expect(selectApproved(many, catalog(), 99).length).toBe(MAX_SELECTIONS);
    expect(selectApproved(many, catalog(), 0)).toEqual([]);
  });

  it("every href in the real catalog is an in-app hash the app built", () => {
    const c = catalog({}, { practices });
    const picks = selectApproved([...c.keys()], c, MAX_SELECTIONS);
    for (const pick of picks) expect(pick.href).toMatch(/^#\/(behaviors|journal\?shelf=[a-z-]+)$/);
  });
});

/* V15 AI-02 — typed answer objects: the server catalog for a turn and the
   model's picks against it. Synthetic ids/context only. */
import { buildAnswerObjectCatalog, normalizeAnswerObjects, renderAnswerObjectsBlock, selectAnswerObjects } from "./approvedSelector";
import { learnCardById } from "../learn/learnCards";

describe("V15 AI-02 answer objects — server-validated typed refs", () => {
  const PILOT_CARD = "cognitive-flexibility";
  const objects = (over: Partial<Parameters<typeof buildAnswerObjectCatalog>[0]> = {}) => buildAnswerObjectCatalog({
    ageMonths: AGE, now: NOW, learnCardId: "bedtime-routine", activeProgramId: "steady-nights",
    candidates: [{ kind: "routine", id: "bedtime" }, { kind: "area", id: "talking" }, { kind: "learn", id: PILOT_CARD }],
    ...over,
  });

  it("offers only live, eligible existing objects under namespaced keys", () => {
    expect(learnCardById(PILOT_CARD, NOW)).toBeDefined();
    expect([...objects().keys()]).toEqual(["learn.bedtime-routine", "routine.bedtime", "area.talking", `learn.${PILOT_CARD}`, "program.steady-nights"]);
  });

  it("returns bare { kind, id } refs for picked keys; unknown, bare and hostile ids drop", () => {
    const picks = selectAnswerObjects(["routine.bedtime", "bedtime", "learn.not-a-read", "https://evil.example", "#/practice?routine=bedtime", "area.talking"], objects());
    expect(picks).toEqual([{ kind: "routine", id: "bedtime" }, { kind: "area", id: "talking" }]);
    for (const p of picks) expect(Object.keys(p).sort()).toEqual(["id", "kind"]);
  });

  it("drops a withdrawn or expired Learn read (the pilot window closed)", () => {
    const after = new Date(new Date(PILOT_BETA_UNTIL).getTime() + 1000);
    expect(selectAnswerObjects([`learn.${PILOT_CARD}`, "program.steady-nights"], objects({ now: after }))).toEqual([]);
  });

  it("a client cannot name a program into the answer: only the server-read active enrolment", () => {
    const c = objects({ activeProgramId: null, candidates: [{ kind: "program", id: "steady-nights" }, { kind: "program", id: "talk-together" }] });
    expect(selectAnswerObjects(["program.steady-nights", "program.talk-together"], c)).toEqual([]);
  });

  it("drops routines not offered at the child's age, unknown areas and malformed candidates", () => {
    const c = objects({ ageMonths: 96, candidates: [{ kind: "routine", id: "potty" }, { kind: "area", id: "sleep" }, "routine.bedtime", { kind: "url", id: "x" }, { kind: "routine", id: "../admin" }] });
    expect(selectAnswerObjects(["routine.potty", "area.sleep", "url.x"], c)).toEqual([]);
  });

  it("the prompt block lists the keys (and is empty — byte-identical requests — when nothing is offered)", () => {
    const block = renderAnswerObjectsBlock(objects());
    expect(block).toContain("ARBOR OBJECTS");
    expect(block).toContain('- routine.bedtime — ready-made routine: "Calm bedtime"');
    expect(renderAnswerObjectsBlock(buildAnswerObjectCatalog({ ageMonths: AGE, now: NOW }))).toBe("");
  });

  it("the client seam keeps known kinds with slug ids only, deduped (the renderer resolves, then shows at most three)", () => {
    expect(normalizeAnswerObjects([
      { kind: "learn", id: "bedtime-routine", href: "javascript:alert(1)" },
      { kind: "learn", id: "bedtime-routine" },
      { kind: "record", id: "behaviorLogs:x" },
      { kind: "area", id: "Talking" },
      "routine.bedtime",
      { kind: "routine", id: "bedtime" },
      { kind: "area", id: "body" },
      { kind: "area", id: "talking" },
    ])).toEqual([{ kind: "learn", id: "bedtime-routine" }, { kind: "routine", id: "bedtime" }, { kind: "area", id: "body" }, { kind: "area", id: "talking" }]);
    expect(normalizeAnswerObjects({ kind: "learn", id: "x" })).toEqual([]);
  });
});
