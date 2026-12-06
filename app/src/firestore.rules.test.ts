import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc } from "firebase/firestore";

const describeRules = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

describeRules("Firestore security rules", () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: "arbor-rules-test",
      firestore: {
        rules: fs.readFileSync(path.join(process.cwd(), "..", "firestore.rules"), "utf8")
      }
    });

    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, "families/f1"), { familyId: "f1" });
      await setDoc(doc(db, "families/f1/members/u1"), { userId: "u1", role: "parent" });
      await setDoc(doc(db, "children/c1"), { childId: "c1", familyId: "f1" });
      // N1-05 / N1-07: one family's rollup and one family's mailing consent,
      // seeded through the admin bypass so the cross-user denials below are
      // testing the RULES and not the absence of a document.
      await setDoc(doc(db, "retentionRollups/u1"), { firstSeen: "2026-09-01", activeDays: ["2026-09-01"] });
      await setDoc(doc(db, "digestOptIn/u1"), { email: "u1@example.com", language: "en", optedInAt: "2026-09-01T00:00:00.000Z", lastSentAt: null });
    });
  });

  afterAll(async () => {
    await testEnv?.cleanup();
  });

  it("allows a logged-in family member to read a child document", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    await assertSucceeds(getDoc(doc(db, "children/c1")));
  });

  it("denies a logged-in non-member from reading a child document", async () => {
    const db = testEnv.authenticatedContext("u2").firestore();
    await assertFails(getDoc(doc(db, "children/c1")));
  });

  /* ── UX-04 / AI-03: an approved AI proposal commits only into the caller's own child ── */

  it.each(["behaviorLogs", "milestones", "conversationChanges"])(
    "lets the owner commit an approved proposal into their own child's %s",
    async (collectionName) => {
      const db = testEnv.authenticatedContext("u1").firestore();
      await assertSucceeds(setDoc(doc(db, `users/u1/children/c1/${collectionName}/p1`), { id: "p1", confirmedBy: "parent" }));
    },
  );

  it.each(["behaviorLogs", "milestones", "conversationChanges"])(
    "DENIES another account or a signed-out caller committing into the owner's child %s (a client-supplied childId grants nothing)",
    async (collectionName) => {
      const other = testEnv.authenticatedContext("u2").firestore();
      await assertFails(setDoc(doc(other, `users/u1/children/c1/${collectionName}/p2`), { id: "p2", childId: "c1", confirmedBy: "parent" }));
      await assertFails(getDoc(doc(other, `users/u1/children/c1/${collectionName}/p1`)));
      const anon = testEnv.unauthenticatedContext().firestore();
      await assertFails(setDoc(doc(anon, `users/u1/children/c1/${collectionName}/p3`), { id: "p3" }));
    },
  );

  /* ── Family plan v1: familyPlanDates under the child ─────────────────── */

  it("lets the owner read and write their child's family plan dates", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/children/c1/familyPlanDates/d1");
    await assertSucceeds(setDoc(ref, { id: "d1", title: "Synthetic visit", date: "2026-11-19", status: "open" }));
    await assertSucceeds(getDoc(ref));
  });

  it("DENIES another account reading or writing the owner's family plan directly (a co-parent answers through the server only)", async () => {
    const db = testEnv.authenticatedContext("u2").firestore();
    const ref = doc(db, "users/u1/children/c1/familyPlanDates/d1");
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, { id: "d1", status: "done" }));
  });

  it("denies an UNAUTHENTICATED read of family plan dates", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "users/u1/children/c1/familyPlanDates/d1")));
  });

  it("the family-scoped child tree: a family member may, a non-member may not", async () => {
    await assertSucceeds(setDoc(doc(testEnv.authenticatedContext("u1").firestore(), "children/c1/familyPlanDates/d2"), { id: "d2" }));
    await assertFails(getDoc(doc(testEnv.authenticatedContext("u2").firestore(), "children/c1/familyPlanDates/d2")));
  });

  it("H32: no client reads or writes the calendar subscription record (the owner included; the server owns it)", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/calendarFeed/current");
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, { tokenHash: "0".repeat(64) }));
  });

  /* ── B-PLAY-20: learnReads — card id + read time, nothing else ───────── */

  const READ = { id: "serve-and-return", cardId: "serve-and-return", readAt: "2026-11-28T09:30:00.000Z" };

  it("lets the owner write, read and delete their child's Learn read in shape", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/children/c1/learnReads/serve-and-return");
    await assertSucceeds(setDoc(ref, READ));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(setDoc(ref, { ...READ, readAt: "2026-11-28T10:00:00.000Z" }));
    await assertSucceeds(deleteDoc(ref));
  });

  it("refuses a Learn read with any extra field (no free text, no reflection, no pulse)", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/children/c1/learnReads/serve-and-return");
    await assertFails(setDoc(ref, { ...READ, reflection: "synthetic private note" }));
    await assertFails(setDoc(ref, { ...READ, helpful: 1 }));
    await assertFails(setDoc(ref, { ...READ, kind: "card" }));
  });

  it("refuses a Learn read with a missing field, a wrong type, an id mismatch or a bad shape", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/children/c1/learnReads/serve-and-return");
    await assertFails(setDoc(ref, { id: READ.id, cardId: READ.cardId }));
    await assertFails(setDoc(ref, { ...READ, readAt: 1764322200000 }));
    await assertFails(setDoc(ref, { ...READ, readAt: "yesterday" }));
    await assertFails(setDoc(ref, { ...READ, cardId: "another-card" }));
    await assertFails(setDoc(ref, { ...READ, id: "another-card" }));
    const long = "a".repeat(65);
    await assertFails(setDoc(doc(db, `users/u1/children/c1/learnReads/${long}`), { id: long, cardId: long, readAt: READ.readAt }));
    await assertFails(setDoc(doc(db, "users/u1/children/c1/learnReads/Not_A_Card"), { id: "Not_A_Card", cardId: "Not_A_Card", readAt: READ.readAt }));
    await assertFails(setDoc(doc(db, "users/u1/children/c1/learnReads/serve-and-return/deeper/x"), { note: "x" }));
  });

  it("DENIES another account reading or writing the owner's Learn reads", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "users/u1/children/c1/learnReads/serve-and-return"), READ);
    });
    const db = testEnv.authenticatedContext("u2").firestore();
    const ref = doc(db, "users/u1/children/c1/learnReads/serve-and-return");
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, READ));
    await assertFails(deleteDoc(ref));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), "users/u1/children/c1/learnReads/serve-and-return")));
  });

  it("the owner's other per-child collections and account documents keep their open owner rule", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    await assertSucceeds(setDoc(doc(db, "users/u1/children/c1"), { id: "c1", name: "Synthetic" }));
    await assertSucceeds(setDoc(doc(db, "users/u1/children/c1/savedLearn/serve-and-return"), { id: "serve-and-return", savedAt: READ.readAt, any: "shape" }));
    await assertSucceeds(setDoc(doc(db, "users/u1"), { displayName: "Synthetic" }));
  });

  /* ── B-PLAY-21: the family's way, owner-only and in shape ─────────────── */

  const WAY = { charter: ["Courage", "Honesty"], lens: "Gentle Coach", updatedAt: "2026-12-01T10:00:00.000Z" };

  it("lets the owner write and read the family's way in shape (nulls allowed)", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/familyWay/current");
    await assertSucceeds(setDoc(ref, WAY));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(setDoc(ref, { charter: null, lens: "Gentle Coach", updatedAt: WAY.updatedAt }));
    await assertSucceeds(setDoc(ref, { charter: ["Courage"], lens: null, updatedAt: WAY.updatedAt }));
    await assertSucceeds(deleteDoc(ref));
  });

  it("DENIES a family's way out of shape: extra field, missing field, long charter, long tone, bad stamp, other doc id", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/familyWay/current");
    await assertFails(setDoc(ref, { ...WAY, note: "free text" }));
    await assertFails(setDoc(ref, { charter: WAY.charter, lens: WAY.lens }));
    await assertFails(setDoc(ref, { ...WAY, charter: Array.from({ length: 13 }, (_, i) => `v${i}`) }));
    await assertFails(setDoc(ref, { ...WAY, charter: "Courage" }));
    await assertFails(setDoc(ref, { ...WAY, lens: "x".repeat(65) }));
    await assertFails(setDoc(ref, { ...WAY, lens: "" }));
    await assertFails(setDoc(ref, { ...WAY, updatedAt: "yesterday" }));
    await assertFails(setDoc(doc(db, "users/u1/familyWay/other"), WAY));
    await assertFails(setDoc(doc(db, "users/u1/familyWay/current/deeper/x"), { note: "x" }));
  });

  it("DENIES another account or a signed-out reader the owner's family way", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "users/u1/familyWay/current"), WAY);
    });
    const other = testEnv.authenticatedContext("u2").firestore();
    await assertFails(getDoc(doc(other, "users/u1/familyWay/current")));
    await assertFails(setDoc(doc(other, "users/u1/familyWay/current"), WAY));
    await assertFails(deleteDoc(doc(other, "users/u1/familyWay/current")));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), "users/u1/familyWay/current")));
  });

  it("account deletion's real users/{uid} executor removes the family's way (the erase of both fields)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "users/u9"), { displayName: "Synthetic" });
      await setDoc(doc(context.firestore(), "users/u9/familyWay/current"), WAY);
    });
    const { createFirestoreDeletionOps } = await import("./server/accountDeletion");
    const { createTestConfig } = await import("./testConfig");
    const ops = createFirestoreDeletionOps(
      createTestConfig({ firebaseProjectId: "arbor-rules-test", firestoreDatabaseId: "(default)" }),
      { eraseChild: async () => 0, pushTokensRemove: async () => undefined, digestOptInRemove: async () => undefined },
    );
    await ops.userTree("u9");
    await testEnv.withSecurityRulesDisabled(async (context) => {
      expect((await getDoc(doc(context.firestore(), "users/u9/familyWay/current"))).exists()).toBe(false);
    });
  });

  it("the family-scoped child tree: members write learnReads only in shape; non-members never", async () => {
    const member = testEnv.authenticatedContext("u1").firestore();
    await assertSucceeds(setDoc(doc(member, "children/c1/learnReads/serve-and-return"), READ));
    await assertSucceeds(getDoc(doc(member, "children/c1/learnReads/serve-and-return")));
    await assertFails(setDoc(doc(member, "children/c1/learnReads/serve-and-return"), { ...READ, note: "free text" }));
    await assertFails(getDoc(doc(testEnv.authenticatedContext("u2").firestore(), "children/c1/learnReads/serve-and-return")));
    await assertFails(setDoc(doc(testEnv.authenticatedContext("u2").firestore(), "children/c1/learnReads/serve-and-return"), READ));
  });

  /* ── N1-05: the cohort read lane's own collections ───────────────────── */

  it("allows a user to read and write their OWN retention rollup", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    await assertSucceeds(getDoc(doc(db, "retentionRollups/u1")));
    await assertSucceeds(setDoc(doc(db, "retentionRollups/u1"), { firstSeen: "2026-09-01", activeDays: ["2026-09-02"] }));
  });

  it("DENIES user B reading user A's retention rollup", async () => {
    const db = testEnv.authenticatedContext("u2").firestore();
    await assertFails(getDoc(doc(db, "retentionRollups/u1")));
    await assertFails(setDoc(doc(db, "retentionRollups/u1"), { firstSeen: "2020-01-01", activeDays: [] }));
  });

  it("denies an UNAUTHENTICATED read of any retention rollup", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "retentionRollups/u1")));
  });

  /* ── N1-07: the mailing consent ──────────────────────────────────────── */

  it("allows a user to read their own digest opt-in but NEVER to write one", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    await assertSucceeds(getDoc(doc(db, "digestOptIn/u1")));
    // The address is set by the server from the VERIFIED identity. A client
    // write is how an arbitrary address would otherwise reach the sender.
    await assertFails(setDoc(doc(db, "digestOptIn/u1"), { email: "attacker@evil.example" }));
  });

  it("DENIES user B reading user A's digest opt-in", async () => {
    const db = testEnv.authenticatedContext("u2").firestore();
    await assertFails(getDoc(doc(db, "digestOptIn/u1")));
  });

  /* ── H36 (Release 2): a carer sees only their ask, and only through the server ── */

  it("H36: a carer (signed in, not a family member) cannot read the owner's plan, the child, or any grant", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, "users/u1/children/c1/familyPlanDates/pickup"), { id: "pickup", title: "Synthetic pickup", date: "2026-11-24", status: "open" });
      await setDoc(doc(db, "users/u1/children/c1/familyPlanDates/party"), { id: "party", title: "Synthetic party", date: "2026-11-29", status: "open" });
      await setDoc(doc(db, "users/u1/children/c1"), { name: "Synthetic Child" });
      await setDoc(doc(db, "shares/g-carer"), { id: "g-carer", role: "carer", taskId: "pickup", ownerUid: "u1", childId: "c1", recipientEmail: "carer@example.test", recipientUid: "carer-1" });
    });
    const db = testEnv.authenticatedContext("carer-1", { email: "carer@example.test", email_verified: true }).firestore();
    // Not even their own ask directly: the projection is the server's.
    await assertFails(getDoc(doc(db, "users/u1/children/c1/familyPlanDates/pickup")));
    await assertFails(getDoc(doc(db, "users/u1/children/c1/familyPlanDates/party")));
    await assertFails(getDoc(doc(db, "users/u1/children/c1")));
    await assertFails(getDoc(doc(db, "children/c1")));
    await assertFails(getDoc(doc(db, "shares/g-carer")));
    await assertFails(setDoc(doc(db, "shares/g-carer"), { revokedAt: null }));
    await assertFails(setDoc(doc(db, "families/f1/members/u1"), { userId: "carer-1" }));
  });

  it("H36: the owner cannot read or write share grants from the client either (server only)", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    await assertFails(getDoc(doc(db, "shares/g-carer")));
    await assertFails(setDoc(doc(db, "shares/g-new"), { role: "carer" }));
  });

  /* ── A2-03: the household's plan and the parent's own reads, above the child ── */

  it("A2-03: the owner reads and writes the household plan, the saved reads and the migration marker", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const date = doc(db, "users/u1/householdPlanDates/d1");
    await assertSucceeds(setDoc(date, { id: "d1", title: "Synthetic pickup", date: "2026-11-19", status: "open", childIds: ["c1"] }));
    await assertSucceeds(getDoc(date));
    await assertSucceeds(deleteDoc(date));
    await assertSucceeds(setDoc(doc(db, "users/u1/parentSavedLearn/serve-and-return"), { id: "serve-and-return", savedAt: READ.readAt }));
    await assertSucceeds(setDoc(doc(db, "users/u1/scopeMigrations/householdPlanDates"), { children: ["c1"], carriedAt: { c1: READ.readAt }, at: READ.readAt }));
    await assertSucceeds(getDoc(doc(db, "users/u1/scopeMigrations/householdPlanDates")));
  });

  it("A2-03: DENIES another account (a family member or a co-parent) and a signed-out reader the household homes", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const admin = context.firestore();
      await setDoc(doc(admin, "users/u1/householdPlanDates/d2"), { id: "d2", title: "Synthetic", date: "2026-11-20", status: "open" });
      await setDoc(doc(admin, "users/u1/parentSavedLearn/serve-and-return"), { id: "serve-and-return", savedAt: READ.readAt });
      await setDoc(doc(admin, "users/u1/parentLearnReads/serve-and-return"), READ);
    });
    for (const db of [testEnv.authenticatedContext("u2").firestore(), testEnv.unauthenticatedContext().firestore()]) {
      for (const path of ["users/u1/householdPlanDates/d2", "users/u1/parentSavedLearn/serve-and-return", "users/u1/parentLearnReads/serve-and-return", "users/u1/scopeMigrations/householdPlanDates"]) {
        await assertFails(getDoc(doc(db, path)));
        await assertFails(setDoc(doc(db, path), { id: "x" }));
      }
    }
  });

  it("A2-03: the parent's read marks hold the Learn-read shape", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    const ref = doc(db, "users/u1/parentLearnReads/serve-and-return");
    await assertSucceeds(setDoc(ref, READ));
    await assertSucceeds(getDoc(ref));
    await assertFails(setDoc(ref, { ...READ, reflection: "synthetic private note" }));
    await assertFails(setDoc(ref, { ...READ, cardId: "another-card" }));
    await assertFails(setDoc(ref, { id: READ.id, cardId: READ.cardId }));
    await assertFails(setDoc(doc(db, "users/u1/parentLearnReads/Not_A_Card"), { id: "Not_A_Card", cardId: "Not_A_Card", readAt: READ.readAt }));
    await assertSucceeds(deleteDoc(ref));
  });

  /* ── A2-10: a household date never names a child in the owner's erase record ── */

  it("A2-10: with no erase record, the owner creates and updates household dates naming children", async () => {
    const db = testEnv.authenticatedContext("u3").firestore();
    const ref = doc(db, "users/u3/householdPlanDates/d1");
    await assertSucceeds(setDoc(ref, { id: "d1", title: "Synthetic pickup", date: "2026-11-19", status: "open", childIds: ["c-alive", "c-gone"] }));
    await assertSucceeds(setDoc(ref, { id: "d1", title: "Synthetic pickup (moved)", date: "2026-11-20", status: "open", childIds: ["c-alive"] }));
  });

  it("A2-10: REFUSES a create or update naming an erased child; allows living children, a family date and a delete", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const admin = context.firestore();
      await setDoc(doc(admin, "users/u4/scopeMigrations/erased"), { children: { "c-gone": "2026-12-06T11:00:00.000Z" }, at: "2026-12-06T11:00:00.000Z" });
      await setDoc(doc(admin, "users/u4/householdPlanDates/d-shared"), { id: "d-shared", title: "Synthetic trip", date: "2026-12-10", status: "open", childIds: ["c-alive"] });
    });
    const db = testEnv.authenticatedContext("u4").firestore();
    // A new date (create) naming only the erased child, or the erased child among others.
    await assertFails(setDoc(doc(db, "users/u4/householdPlanDates/d-new"), { id: "d-new", title: "Synthetic visit", date: "2026-12-08", status: "open", childIds: ["c-gone"] }));
    await assertFails(setDoc(doc(db, "users/u4/householdPlanDates/d-new"), { id: "d-new", title: "Synthetic visit", date: "2026-12-08", status: "open", childIds: ["c-alive", "c-gone"] }));
    // An update from a stale list that still names the erased child.
    const shared = doc(db, "users/u4/householdPlanDates/d-shared");
    await assertFails(setDoc(shared, { id: "d-shared", title: "Synthetic trip", date: "2026-12-10", status: "open", childIds: ["c-alive", "c-gone"] }));
    // The same edits without the erased child, a family date naming no child, and a delete pass.
    await assertSucceeds(setDoc(shared, { id: "d-shared", title: "Synthetic trip (coats)", date: "2026-12-10", status: "open", childIds: ["c-alive"] }));
    await assertSucceeds(setDoc(doc(db, "users/u4/householdPlanDates/d-family"), { id: "d-family", title: "Synthetic bins", date: "2026-12-09", status: "open" }));
    await assertSucceeds(setDoc(doc(db, "users/u4/householdPlanDates/d-family2"), { id: "d-family2", title: "Synthetic bins", date: "2026-12-09", status: "open", childIds: [] }));
    await assertSucceeds(getDoc(shared));
    await assertSucceeds(deleteDoc(shared));
    // Another account is still refused whatever it names.
    const other = testEnv.authenticatedContext("u2").firestore();
    await assertFails(setDoc(doc(other, "users/u4/householdPlanDates/d-x"), { id: "d-x", title: "Synthetic", date: "2026-12-09", status: "open", childIds: ["c-alive"] }));
  });

  it("A2-10 review 3: the erase's client-side household rewrite (eraseChildFromHouseholdDate, under the rules) finishes when a date names two erased children", async () => {
    // Two siblings on one shared date are both in the record (one erase's household write failed,
    // or two devices erased them at once). Each erase's own transaction drops every recorded child.
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const admin = context.firestore();
      await setDoc(doc(admin, "users/u5/scopeMigrations/erased"), { children: { "c-x": "2026-12-06T11:00:00.000Z", "c-y": "2026-12-06T11:01:00.000Z" }, at: "2026-12-06T11:01:00.000Z" });
      await setDoc(doc(admin, "users/u5/householdPlanDates/d-shared"), { id: "d-shared", title: "Synthetic fair", date: "2026-12-10", status: "open", childIds: ["c-x", "c-y", "c-z"] });
      await setDoc(doc(admin, "users/u5/householdPlanDates/d-two"), { id: "d-two", title: "Synthetic pickup", date: "2026-12-11", status: "open", childIds: ["c-x", "c-y"] });
    });
    const { eraseChildFromHouseholdDate } = await import("./lib/scopeMigration");
    const db = testEnv.authenticatedContext("u5").firestore();
    // The rules-unit-testing context is the same modular Firestore instance, typed as compat.
    const client = db as unknown as NonNullable<Parameters<typeof eraseChildFromHouseholdDate>[4]>;
    await expect(eraseChildFromHouseholdDate("u5", "householdPlanDates", "d-shared", "c-y", client)).resolves.toBe("rewritten");
    await expect(eraseChildFromHouseholdDate("u5", "householdPlanDates", "d-shared", "c-x", client)).resolves.toBe("none");
    await expect(eraseChildFromHouseholdDate("u5", "householdPlanDates", "d-two", "c-x", client)).resolves.toBe("removed");
    const shared = await getDoc(doc(db, "users/u5/householdPlanDates/d-shared"));
    expect(shared.data()?.childIds).toEqual(["c-z"]);
    expect((await getDoc(doc(db, "users/u5/householdPlanDates/d-two"))).exists()).toBe(false);
  });

  it("A2-10: the server's Admin SDK writes (co-parent answers, account deletion) are not subject to the rule", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const admin = context.firestore();
      await expect(setDoc(doc(admin, "users/u4/householdPlanDates/d-admin"), { id: "d-admin", title: "Synthetic", date: "2026-12-09", status: "open", childIds: ["c-gone"] })).resolves.toBeUndefined();
    });
  });

  it("allows admin SDK bypass in test setup sanity path", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await expect(setDoc(doc(db, "children/admin-created"), { familyId: "f-admin" })).resolves.toBeUndefined();
    });
  });
});
