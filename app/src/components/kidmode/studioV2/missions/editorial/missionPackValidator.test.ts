/** The mission editorial validator: the shipped pack and the draft template pass; every negative
 *  control from the spec (§6: runtime exposure, missing exit, dangling edge, unheld older game,
 *  missing reading proof, missing bedtime mode, absent true ending before optional play, age-5
 *  Trail) plus unknown asset, missing Hebrew, gendered Hebrew imperative and an active 9–10
 *  profile is REJECTED with its own code; and approval needs human, hash-bound sign-offs. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { shippedMissionRegistries } from "./missionRegistries";
import { validateMissionPack, formatValidation, type IssueCode } from "./missionPackValidator";
import { missionPackHash } from "./missionPackHash";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (file: string): Json => JSON.parse(readFileSync(file, "utf8"));
const SHIPPED = read(path.join(HERE, "..", "valley-missions.research.json"));
const TEMPLATE = read(path.join(HERE, "mission-draft.template.json"));
const reg = shippedMissionRegistries();

const clone = (): Json => structuredClone(SHIPPED);
const run = (pack: unknown) => validateMissionPack(pack, reg, { contentHash: missionPackHash(pack) });
const codes = (pack: unknown): IssueCode[] => run(pack).errors.map((e) => e.code);
const mission = (p: Json, id: string): Json => p.missions.find((m: Json) => m.id === id);
const stage = (p: Json, mid: string, sid: string): Json => mission(p, mid).stages.find((s: Json) => s.id === sid);
const profile = (p: Json, mid: string, pid: string): Json => mission(p, mid).profiles.find((x: Json) => x.id === pid);
const beats = (p: Json): Json[] => p.readingProof.originalBookToPlayProof.beats;

/** Mutate a copy of the shipped pack; the result must fail with `code` (and only fail). */
function rejects(mutate: (p: Json) => void, code: IssueCode): void {
  const p = clone();
  mutate(p);
  const r = run(p);
  expect(r.ok, formatValidation("mutated", r)).toBe(false);
  expect(r.errors.map((e) => e.code)).toContain(code);
}

describe("mission pack validator: real packs pass", () => {
  it("the shipped valley pack passes with no errors", () => {
    const r = run(SHIPPED);
    expect(r.errors, formatValidation("valley", r)).toEqual([]);
    expect(r.notes.join(" ")).toMatch(/Pending sign-offs: editorial, nativeHebrew, rights/);
  });
  it("the draft template passes (it never rots)", () => {
    const r = run(TEMPLATE);
    expect(r.errors, formatValidation("template", r)).toEqual([]);
  });
  it("never throws on junk input", () => {
    for (const junk of [null, 42, "pack", [], {}, { missions: [null] }, { missions: [{ stages: [1], profiles: [2] }] }]) {
      expect(() => run(junk)).not.toThrow();
      expect(run(junk).ok).toBe(false);
    }
  });
});

describe("spec §6: the eight negative controls are rejected", () => {
  it("runtime exposure", () => rejects((p) => { p.runtimeImport = true; }, "runtime-exposure"));
  it("runtime exposure: release-ready while design-staging", () => rejects((p) => { p.releaseReady = true; }, "release-not-approved"));
  it("missing exit", () => rejects((p) => { stage(p, "lantern-relay", "bench").next = ["drive"]; }, "missing-exit"));
  it("dangling edge", () => rejects((p) => { stage(p, "trail-mystery", "choose").next.push("cave"); }, "dangling-edge"));
  it("unheld older game", () => rejects((p) => { profile(p, "lantern-relay", "route-designer").review = "candidate"; }, "older-not-held"));
  it("missing reading proof", () => rejects((p) => { delete p.readingProof; }, "reading-missing"));
  it("missing bedtime mode", () => rejects((p) => { p.readingProof.existingReaderProof.modes = ["alone", "together"]; }, "bedtime-missing"));
  it("absent true ending before optional play (play moved ahead of the ending)", () => rejects((p) => {
    const b = beats(p);
    const play = b.findIndex((x) => x.id === "optional-play");
    const [moved] = b.splice(play, 1);
    b.splice(b.findIndex((x) => x.id === "ending"), 0, moved);
  }, "play-before-ending"));
  it("absent true ending before optional play (no ending at all)", () => rejects((p) => {
    p.readingProof.originalBookToPlayProof.beats = beats(p).filter((x) => x.id !== "ending");
  }, "book-ending-missing"));
  it("age-5 Trail", () => rejects((p) => { profile(p, "trail-mystery", "six-year-trail").ages = [5, 6]; }, "young-room"));
});

describe("further negative controls", () => {
  it("unknown asset id", () => rejects((p) => { stage(p, "festival-banner", "stage").assets = ["stage:plate", "toy:dragon"]; }, "unknown-asset"));
  it("a known asset key passes", () => {
    const p = clone();
    stage(p, "festival-banner", "stage").assets = ["stage:plate", "cast:aya", "room:story", "garage:wheels.big"];
    expect(codes(p)).toEqual([]);
  });
  it("missing HE string", () => rejects((p) => { delete stage(p, "lantern-relay", "invite").copy.he; }, "he-missing"));
  it("missing HE beat in the book", () => rejects((p) => { beats(p)[1].he = " "; }, "he-missing"));
  it("missing EN string", () => rejects((p) => { mission(p, "festival-banner").title.en = ""; }, "en-missing"));
  it("gendered HE imperative (singular 'try')", () => rejects((p) => { stage(p, "lantern-relay", "drive").copy.he = "נסה את המסלול. הדגלים מראים את כיוון הרוח."; }, "he-gendered"));
  it("gendered HE (feminine 'pick', 'your')", () => {
    rejects((p) => { stage(p, "trail-mystery", "choose").copy.he = "בחרי חידה או משלוח."; }, "he-gendered");
    rejects((p) => { beats(p)[7].he = "רוצה להכין קישוט משלך?"; }, "he-gendered");
  });
  it("active 9–10 (game profile widened to 9)", () => rejects((p) => { profile(p, "festival-banner", "design-choice").ages = [7, 8, 9]; }, "older-not-held"));
  it("active 9–10 (book profile un-held)", () => rejects((p) => { p.readingProof.originalBookToPlayProof.profiles[2].status = "candidate-review"; }, "older-not-held"));
  it("active under 5", () => rejects((p) => { profile(p, "festival-banner", "picture-choice").ages = [4, 5, 6]; }, "active-out-of-band"));
  it("unknown room, activity, chapter, creation kind, cast", () => {
    rejects((p) => { mission(p, "festival-banner").rooms.push("attic"); }, "unknown-room");
    rejects((p) => { stage(p, "trail-mystery", "puzzle").activityId = "laser-tag"; }, "unknown-activity");
    rejects((p) => { profile(p, "lantern-relay", "gentle").chapter = "moonRace"; }, "unknown-chapter");
    rejects((p) => { stage(p, "festival-banner", "preview").kind = "sculpture"; }, "unknown-creation-kind");
    rejects((p) => { mission(p, "lantern-relay").cast.push("elsa"); }, "unknown-cast");
  });
  it("an activity outside the mission's room", () => rejects((p) => { mission(p, "lantern-relay").existingActivities.push("fox-trail"); }, "activity-room"));
  it("duplicate stage id and an unreachable stage", () => {
    rejects((p) => { mission(p, "lantern-relay").stages.push({ ...stage(p, "lantern-relay", "retry") }); }, "dup-id");
    rejects((p) => { mission(p, "lantern-relay").stages.push({ id: "island", type: "authored-choice", room: "toybox", next: ["leave"] }); }, "unreachable");
  });
  it("no authored ending reachable", () => rejects((p) => { stage(p, "lantern-relay", "arrival").type = "authored-choice"; }, "no-finish"));
  it("over-long copy and score words", () => {
    rejects((p) => { stage(p, "lantern-relay", "invite").copy.en = "Pep ".repeat(40); }, "text-length");
    rejects((p) => { stage(p, "lantern-relay", "arrival").copy.en = "The lantern is here! You score ten points."; }, "pressure-word");
    rejects((p) => { stage(p, "lantern-relay", "arrival").copy.he = "הפנס הגיע! כל הכבוד."; }, "pressure-word");
  });
});

describe("editorial flow: only human, hash-bound sign-offs approve", () => {
  const signed = (p: Json, hash: string, by = "Kids editorial lead") => ({ by, date: "2026-12-07", packHash: hash });
  const approve = (mutate?: (p: Json, hash: string) => void): Json => {
    const p = clone();
    p.status = "approved"; p.releaseReady = true;
    p.provenance = { drafter: "ai-offline", author: "Kids editorial lead", date: "2026-12-06", tool: "offline drafting step" };
    const hash = missionPackHash(p);
    p.review = { editorial: signed(p, hash), nativeHebrew: signed(p, hash, "Native Hebrew reviewer"), rights: signed(p, hash, "Art and rights approver") };
    mutate?.(p, hash);
    return p;
  };

  it("a fully signed pack may be approved and release-ready", () => {
    const r = run(approve());
    expect(r.errors, formatValidation("approved", r)).toEqual([]);
  });
  it("the hash ignores the bookkeeping (status, releaseReady, review) and nothing else", () => {
    const p = clone();
    const before = missionPackHash(p);
    p.status = "approved"; p.review = { editorial: { by: "x", date: "2026-12-07", packHash: "y" } };
    expect(missionPackHash(p)).toBe(before);
    stage(p, "lantern-relay", "invite").copy.en = "Pep needs a lantern. Shall we go with Rover?";
    expect(missionPackHash(p)).not.toBe(before);
  });
  it("approved without every sign-off is rejected", () => {
    expect(codes(approve((p) => { p.review.rights = null; }))).toContain("approval-incomplete");
    expect(codes(approve((p) => { delete p.review; }))).toContain("approval-incomplete");
  });
  it("an AI cannot sign or be the accountable author", () => {
    expect(codes(approve((p, h) => { p.review.editorial = signed(p, h, "Claude"); }))).toContain("ai-signoff");
    expect(codes(approve((p) => { p.provenance.author = "Gemini model"; }))).toContain("ai-signoff");
  });
  it("a mission's own provenance is checked like the pack's (human author, named AI tool)", () => {
    rejects((p) => { mission(p, "valley-band").provenance.author = "Claude"; }, "ai-signoff");
    rejects((p) => { delete mission(p, "bottle-post").provenance.tool; }, "provenance");
    rejects((p) => { mission(p, "bottle-post").provenance.drafter = "robot"; }, "provenance");
  });
  it("the wave-4 missions record an AI-assisted draft with no invented human sign-off", () => {
    for (const id of ["valley-band", "bottle-post"]) {
      const m = mission(SHIPPED, id);
      expect(m.provenance.drafter, id).toBe("ai-assisted");
      expect(m.provenance.author, id).toMatch(/^pending\b/);
      expect(m.review, id).toBeUndefined();
    }
    expect(SHIPPED.status).toBe("design-staging-only");
    expect(SHIPPED.review).toBeUndefined();
  });
  it("an edit after sign-off voids the approval", () => {
    expect(codes(approve((p) => { stage(p, "lantern-relay", "invite").copy.en = "A changed line after review."; }))).toContain("approval-stale");
  });
  it("in-review and approved packs need provenance; an AI draft names its offline tool", () => {
    expect(codes(approve((p) => { delete p.provenance; }))).toContain("provenance");
    const r = codes(approve((p) => { delete p.provenance.tool; }));
    expect(r).toContain("provenance");
  });
});
