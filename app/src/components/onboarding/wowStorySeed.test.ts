/**
 * W5 — Wow → Story seed. The onboarding comic must become a durable artifact
 * through the EXISTING savedComics shelf path (Masterplan Wave 5), never a new
 * collection or write pipeline. Source-based guards (vitest in node, no jsdom)
 * + a hard pin on the CHILD_SUBCOLLECTIONS GDPR registry staying unchanged.
 */
import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { CHILD_SUBCOLLECTIONS } from "../../lib/childData";

const SRC_ROOT = path.resolve(__dirname, "../..");
const read = (rel: string) => fs.readFileSync(path.join(SRC_ROOT, rel), "utf8");

const wow = read("components/onboarding/WowOnboarding.tsx");

describe("Wow → Story seed reuses the existing savedComics path exactly", () => {
  it("writes through useChildCollection(savedComics) — the ComicsTab save path", () => {
    expect(wow).toMatch(/useChildCollection<SavedComicMeta>\([^)]*"savedComics"\)/);
    expect(wow).toContain("toSavedComicMeta(");
    expect(wow).toContain(".upsert(");
  });

  it("savedComics is the ONLY collection WowOnboarding touches (no new collection names)", () => {
    const collections = [...wow.matchAll(/useChildCollection[^(]*\(([^)]*)\)/g)]
      .map((m) => m[1])
      .flatMap((args) => [...args.matchAll(/"([^"]+)"/g)].map((q) => q[1]));
    expect(collections).toEqual(["savedComics"]);
  });

  it("seeds metadata only — no page-art persistence into Firestore/localStorage (W5.4 doctrine)", () => {
    // The seeded HeroComic carries no page art.
    expect(wow).toContain("pageUrls: []");
    // No art-persistence calls sneak in through the seed.
    expect(wow).not.toContain("putComicPage");
    expect(wow).not.toContain("setScene(");
  });

  it("dedupes once per child via arbor.wow.seeded.{childId} + stable doc id", () => {
    expect(wow).toContain("`arbor.wow.seeded.${activeChild.id}`");
    // The doc id is the adventureId (one shelf slot per adventure — upsert, never duplicate).
    expect(wow).toMatch(/id:\s*firstStory\.id/);
    expect(wow).toMatch(/adventureId:\s*firstStory\.id/);
  });

  it("the fallback pre-composed page seeds too — the gate is a RENDERED page (result.url), not fallback:false", () => {
    expect(wow).toMatch(/if \(result\.url\) \{/);
    expect(wow).not.toMatch(/!result\.fallback[\s\S]{0,200}upsert/);
  });

  it("documents the known timeline gap (savedComics is not a buildTimeline source)", () => {
    expect(wow).toContain("timeline gap");
  });
});

describe("CHILD_SUBCOLLECTIONS registry pin — the seed invented NO new sink", () => {
  it("savedComics is already registered for GDPR export/erasure", () => {
    expect(CHILD_SUBCOLLECTIONS).toContain("savedComics");
  });

  it("the registry is byte-for-byte the expected list (no accidental additions, removals or reorders)", () => {
    // Entries are added ONLY by a deliberate feature that registers a new
    // per-child sink, and each addition names its item here so an accidental
    // one still turns this red. LC-12 added "apptFollowUps" (what the
    // professional said after a visit, in the parent's own words) — a per-child
    // sink, so it must ride the GDPR export (Art. 15/20) and erase (Art. 17)
    // sweeps and be counted in the deletion receipt.
    expect(CHILD_SUBCOLLECTIONS).toEqual([
      "behaviorLogs",
      "milestones",
      "actionPlans",
      "savedStories",
      "contacts",
      "weeklyReports",
      "briefs",
      "insights",
      "growthEntries",
      "conversations",
      "conversationChanges",
      "familyTopics", // Companion: parent questions participate in export and erase.
      "playLogs",
      "actionLoops",
      "savedLearn",
      "learnReads",
      "screenings",
      "devScoreSnapshots",
      "routines",
      "goalObservations",
      "goals",
      "practiceEvents",
      "speechAttempts",
      "langObs",
      "mimicSessions",
      "missionRecords",
      "heroRuns",
      "heroRenders", // B-KID-127: the kept personalised story text
      "kidSouvenirs", // B-KID-96: the souvenir ledger (registered, not invented by the seed)
      "studioQuestProgress", // fixed finite quest choices, child export and erase
      "bookBookmarks", // edition-bound private reading position
      "books", // B-BOOK-75: composed Everyday Plan books (the parent's choices)
      "journeyObjectives",
      "adventureResults",
      "bandSnapshots",
      "appointments",
      "apptQuestions",
      "apptFollowUps", // LC-12
      "wellness",
      "savedComics",
      "keepsakes", // B-GROWTH-10 (4ccb483): milestone keepsakes moved from device-local into the registered record
      "bookAssets", // B-BOOK-36 (release): the metadata of the child's private picture-book files (hero sheet, narration) — exported and erased with the child
      "sleepLogs", // B-PROG-06 (Steady Nights): the sleep diary, one doc per night (routine tap + morning times) — exported and erased with the child
      "programs", // B-PROG-01 (program engine): the child's program enrolments (programId, start day, week, status, own-first-week baseline) — exported and erased with the child
      "familyGoals", // B-PROG-07: the family's goals in their own words, their own scale labels and scores — exported and erased with the child
      "coachSessions", // B-PROG-10: the guided tier's booked sessions (slot, day, the family's agreed line) — exported and erased with the child
      "heroSheet", // B-GAME-13c: the hero's pose sheet (generated art, registered for export + erase)
      "studioCreations", // B-GA-09: the child's saved studio toys (kid mode), found by the sink sweep
      "bookReads", // B-BOOK-51: the one finished-book ledger (catalogue id, language, time; no path or choice)
      "familyPlanDates", // Family plan v1: kindergarten dates, who has each, requests between the family's adults, history
      "lookBacks", // H04 Phase B (Release 2): the Sunday look-back word, one row per week
      "talkClips", // H18 (Release 2): the clip coach's kept notes (no audio)
    ]);
  });
});
