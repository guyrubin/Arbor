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

  // B-GA-02. Run against both direct client write paths, including queued writes
  // from an installed build that predates the clinical cutoff.
  describe.each(["users/u1/children/c1", "children/c1"])("programs under %s", (root) => {
    it.each(["talk-together", "steady-nights"])("denies enrolment and resumption of %s, preserving history and exit", async (programId) => {
      const path = `${root}/programs/${programId}.2026-11-01`;
      const ref = doc(testEnv.authenticatedContext("u1").firestore(), path);
      const row = { programId, startedAt: "2026-11-01", status: "active" };
      await assertFails(setDoc(ref, row));
      await assertFails(setDoc(ref, { ...row, status: "paused" }));
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), path), row);
      });
      await assertSucceeds(getDoc(ref));
      await assertFails(setDoc(ref, { currentWeek: 2 }, { merge: true }));
      await assertSucceeds(setDoc(ref, { status: "paused" }, { merge: true }));
      await assertFails(setDoc(ref, { status: "active" }, { merge: true }));
      await assertFails(setDoc(ref, row));
      await assertSucceeds(setDoc(ref, { status: "done" }, { merge: true }));
      await assertFails(setDoc(ref, { status: "active" }, { merge: true }));
      await assertSucceeds(deleteDoc(ref));
    });

    it("preserves unrelated home programmes within existing ownership checks", async () => {
      const path = `${root}/programs/home-slp.2026-11-01`;
      const ref = doc(testEnv.authenticatedContext("u1").firestore(), path);
      const row = { programId: "home-slp", startedAt: "2026-11-01", status: "active" };
      await assertFails(setDoc(doc(testEnv.authenticatedContext("u2").firestore(), path), row));
      await assertSucceeds(setDoc(ref, row));
      await assertFails(setDoc(ref, { programId: "talk-together", status: "paused" }, { merge: true }));
      await assertSucceeds(setDoc(ref, { status: "paused" }, { merge: true }));
      await assertSucceeds(setDoc(ref, row));
      await assertSucceeds(deleteDoc(ref));
    });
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
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "children/c1/memoryEvents/e2"), { eventId: "e2", childId: "c1", familyId: "f1" });
    });
    const member = testEnv.authenticatedContext("u1").firestore();
    await assertSucceeds(setDoc(doc(member, "children/c1/savedStories/s1"), { id: "s1" }));
    await assertSucceeds(getDoc(doc(member, "children/c1/savedStories/s1")));
    await assertSucceeds(getDoc(doc(member, "children/c1/memoryEvents/e2")));
    const other = testEnv.authenticatedContext("u2").firestore();
    await assertFails(getDoc(doc(other, "children/c1/memoryEvents/e2")));
    await assertFails(getDoc(doc(other, "children/c1/savedStories/s1")));
    await assertFails(setDoc(doc(other, "children/c1/savedStories/s2"), { id: "s2" }));
    await assertFails(setDoc(doc(other, "children/c1/memoryEvents/e3"), { eventId: "e3", childId: "c1" }));
  });

  it("the memory ledger is appended by the server only: no client writes memoryEvents in either tree", async () => {
    const member = testEnv.authenticatedContext("u1").firestore();
    // Not even a member, into its own child, with a matching or another child's id.
    await assertFails(setDoc(doc(member, "children/c1/memoryEvents/e4"), { eventId: "e4", childId: "c1", familyId: "f1" }));
    await assertFails(setDoc(doc(member, "children/c1/memoryEvents/e5"), { eventId: "e5", childId: "c-other", familyId: "f1" }));
    await assertFails(deleteDoc(doc(member, "children/c1/memoryEvents/e2")));
    // Nor under the account's own tree, at any depth.
    await assertFails(setDoc(doc(member, "users/u1/children/c1/memoryEvents/e6"), { eventId: "e6", childId: "c-other" }));
    await assertFails(setDoc(doc(member, "users/u1/children/c-any/notes/n1/memoryEvents/e7"), { eventId: "e7", childId: "c-other" }));
    await assertFails(setDoc(doc(member, "users/u1/scratch/x/memoryEvents/e8"), { eventId: "e8", childId: "c-other" }));
  });

  it("families and members are provisioned by the server only: no `members` collection under an account's own tree", async () => {
    const db = testEnv.authenticatedContext("u2").firestore();
    await assertFails(setDoc(doc(db, "users/u2/x/f1/members/m"), { userId: "u2", role: "parent" }));
    await assertFails(setDoc(doc(db, "users/u2/x/default-family/members/u2"), { userId: "u2", role: "parent" }));
    await assertFails(setDoc(doc(db, "users/u2/children/c9/x/f1/members/u2"), { userId: "u2" }));
    // The account's ordinary nested documents keep the owner rule.
    await assertSucceeds(setDoc(doc(db, "users/u2/x/f1/notes/m"), { any: "shape" }));
    await assertSucceeds(setDoc(doc(db, "users/u2/children/c9/milestones/m1"), { id: "m1" }));
  });

  it("the legacy shared 'default-family' is nobody's: its members neither read nor write its children", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const admin = context.firestore();
      await setDoc(doc(admin, "families/default-family"), { familyId: "default-family" });
      await setDoc(doc(admin, "families/default-family/members/u5"), { userId: "u5", role: "parent" });
      await setDoc(doc(admin, "children/legacy-b"), { childId: "legacy-b", familyId: "default-family" });
      await setDoc(doc(admin, "children/legacy-b/memoryEvents/e1"), { eventId: "e1", childId: "legacy-b", familyId: "default-family" });
      await setDoc(doc(admin, "children/legacy-b/savedStories/s1"), { id: "s1" });
    });
    const db = testEnv.authenticatedContext("u5").firestore();
    await assertFails(getDoc(doc(db, "families/default-family")));
    await assertFails(getDoc(doc(db, "families/default-family/members/u5")));
    await assertFails(getDoc(doc(db, "children/legacy-b")));
    await assertFails(setDoc(doc(db, "children/legacy-b"), { childId: "legacy-b", familyId: "default-family", name: "x" }));
    await assertFails(getDoc(doc(db, "children/legacy-b/memoryEvents/e1")));
    await assertFails(setDoc(doc(db, "children/legacy-b/memoryEvents/e2"), { eventId: "e2", childId: "legacy-b" }));
    await assertFails(getDoc(doc(db, "children/legacy-b/savedStories/s1")));
    await assertFails(setDoc(doc(db, "children/legacy-b/savedStories/s2"), { id: "s2" }));
  });

  /* ── OWN-1: families, members and family-scoped children are provisioned by the server only ── */

  it("OWN-1: a signed-in non-member cannot create a family or make itself a member (the legacy shared id included)", async () => {
    const db = testEnv.authenticatedContext("u2").firestore();
    await assertFails(setDoc(doc(db, "families/x"), { familyId: "x" }));
    for (const familyId of ["x", "f1", "default-family"]) {
      await assertFails(setDoc(doc(db, `families/${familyId}/members/u2`), { userId: "u2", role: "parent" }));
      await assertFails(setDoc(doc(db, `families/${familyId}/childRefs/c1`), { childId: "c1", familyId }));
    }
    await assertFails(getDoc(doc(db, "families/f1")));
    await assertFails(getDoc(doc(db, "families/f1/members/u1")));
  });

  it("OWN-1: even a real member cannot add, change or remove a membership, or create a family", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    await assertFails(setDoc(doc(db, "families/f1/members/u1"), { userId: "u1", role: "owner" }));
    await assertFails(setDoc(doc(db, "families/f1/members/u3"), { userId: "u3", role: "parent" }));
    await assertFails(deleteDoc(doc(db, "families/f1/members/u1")));
    await assertFails(setDoc(doc(db, "families/f1/childRefs/c9"), { childId: "c9", familyId: "f1" }));
    await assertFails(setDoc(doc(db, "families/f-new"), { familyId: "f-new" }));
    await assertFails(setDoc(doc(db, "families/f1"), { familyId: "f1", ownerUid: "u1", plan: "family" }));
    await assertFails(deleteDoc(doc(db, "families/f1")));
  });

  it("OWN-1: a signed-in user cannot create a family-scoped child document", async () => {
    await assertFails(setDoc(doc(testEnv.authenticatedContext("u2").firestore(), "children/y"), { childId: "y", familyId: "default-family" }));
    await assertFails(setDoc(doc(testEnv.authenticatedContext("u1").firestore(), "children/y"), { childId: "y", familyId: "f1" }));
  });

  it("OWN-1: the plan homes never live in the family-scoped tree (member or not)", async () => {
    for (const uid of ["u1", "u2"]) {
      const db = testEnv.authenticatedContext(uid).firestore();
      for (const name of ["familyPlanDates", "householdPlanDates"]) {
        await assertFails(setDoc(doc(db, `children/c1/${name}/d9`), { id: "d9" }));
        await assertFails(getDoc(doc(db, `children/c1/${name}/d9`)));
        await assertFails(setDoc(doc(db, `children/y/${name}/d9`), { id: "d9" }));
      }
    }
  });

  it("OWN-1: a real member (provisioned by the server) still reads the family and the child, and never rewrites the child document", async () => {
    const db = testEnv.authenticatedContext("u1").firestore();
    await assertSucceeds(getDoc(doc(db, "families/f1")));
    await assertSucceeds(getDoc(doc(db, "families/f1/members/u1")));
    await assertSucceeds(getDoc(doc(db, "children/c1")));
    await assertFails(setDoc(doc(db, "children/c1"), { childId: "c1", familyId: "f1", name: "Synthetic" }));
    await assertFails(setDoc(doc(db, "children/c1"), { childId: "c1", familyId: "x" }));
    await assertFails(deleteDoc(doc(db, "children/c1")));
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
      { eraseChild: async () => 0, mayEraseChild: async () => false, pushTokensRemove: async () => undefined, digestOptInRemove: async () => undefined },
    );
    await ops.userTree("u9");
    await testEnv.withSecurityRulesDisabled(async (context) => {
      expect((await getDoc(doc(context.firestore(), "users/u9/familyWay/current"))).exists()).toBe(false);
    });
  });

  /* ── OWN-1: a client-writable profile doc is never authority over another family's child ── */

  it("account deletion with a planted profile doc for another family's child leaves that child's server data intact", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, "families/fam-v"), { familyId: "fam-v" });
      await setDoc(doc(db, "families/fam-v/members/victim-v"), { userId: "victim-v", role: "parent" });
      await setDoc(doc(db, "children/kid-v"), { childId: "kid-v", familyId: "fam-v" });
      await setDoc(doc(db, "children/kid-v/memoryEvents/e1"), { childId: "kid-v", familyId: "fam-v", fact: "Synthetic" });
      await setDoc(doc(db, "families/fam-own/members/deleter-v"), { userId: "deleter-v", role: "parent" });
      await setDoc(doc(db, "children/kid-own"), { childId: "kid-own", familyId: "fam-own" });
    });
    const deleter = testEnv.authenticatedContext("deleter-v").firestore();
    // The owner rule lets an account write its own users tree for any id.
    await assertSucceeds(setDoc(doc(deleter, "users/deleter-v/children/kid-v"), { id: "kid-v", name: "Planted" }));
    await assertSucceeds(setDoc(doc(deleter, "users/deleter-v/children/kid-own"), { id: "kid-own", name: "Synthetic" }));

    const { createFirestoreDeletionOps } = await import("./server/accountDeletion");
    const { createTestConfig } = await import("./testConfig");
    const { getFirestore } = await import("firebase-admin/firestore");
    const { FamilyService } = await import("./families/familyService");
    const erased: string[] = [];
    let families: InstanceType<typeof FamilyService> | undefined;
    const ops = createFirestoreDeletionOps(
      createTestConfig({ firebaseProjectId: "arbor-rules-test", firestoreDatabaseId: "(default)" }),
      {
        // Stands in for the per-child server erase: it deletes the child doc and its ledger.
        eraseChild: async (_uid, childId) => { erased.push(childId); await getFirestore().recursiveDelete(getFirestore().collection("children").doc(childId)); return 1; },
        mayEraseChild: (uid, childId) => families!.mayEraseChild(uid, childId),
        pushTokensRemove: async () => undefined,
        digestOptInRemove: async () => undefined,
      },
    );
    families = new FamilyService(getFirestore());
    await ops.childData("deleter-v");
    await ops.userTree("deleter-v");
    expect(erased).toEqual(["kid-own"]);
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      expect((await getDoc(doc(db, "children/kid-v"))).exists()).toBe(true);
      expect((await getDoc(doc(db, "children/kid-v/memoryEvents/e1"))).exists()).toBe(true);
      expect((await getDoc(doc(db, "children/kid-own"))).exists()).toBe(false);
      expect((await getDoc(doc(db, "users/deleter-v/children/kid-v"))).exists()).toBe(false);
    });
  });

  it("account deletion while the legacy-claim index query fails keeps the legacy owner's proof and server data, and fails the receipt", async () => {
    const { getFirestore } = await import("firebase-admin/firestore");
    const { createFirestoreDeletionOps, runAccountDeletion } = await import("./server/accountDeletion");
    const { createTestConfig } = await import("./testConfig");
    const { FamilyService, LEGACY_FAMILY_ID } = await import("./families/familyService");
    const erased: string[] = [];
    let families: InstanceType<typeof FamilyService> | undefined;
    const real = createFirestoreDeletionOps(
      createTestConfig({ firebaseProjectId: "arbor-rules-test", firestoreDatabaseId: "(default)" }),
      {
        eraseChild: async (_uid, childId) => { erased.push(childId); return 1; },
        mayEraseChild: (uid, childId) => families!.mayEraseChild(uid, childId),
        eraseStanding: (uid, childId) => families!.eraseStanding(uid, childId),
        pushTokensRemove: async () => undefined,
        digestOptInRemove: async () => undefined,
      },
    );
    const admin = getFirestore();
    await admin.doc("users/legacy-del/children/kid-ld").set({ id: "kid-ld", name: "Synthetic" });
    await admin.doc("users/legacy-del/insights/i1").set({ note: "Synthetic" });
    await admin.doc("children/kid-ld").set({ childId: "kid-ld", familyId: LEGACY_FAMILY_ID });
    await admin.doc("children/kid-ld/memoryEvents/e1").set({ childId: "kid-ld", familyId: LEGACY_FAMILY_ID, fact: "Synthetic" });
    // The children.id collection-group query fails (index still building); every other read is real.
    const failingIndex = new Proxy(admin, {
      get(target, prop) {
        if (prop === "collectionGroup") {
          return (name: string) => name === "children"
            ? { where: () => ({ get: async () => { throw new Error("FAILED_PRECONDITION: index not ready"); } }) }
            : target.collectionGroup(name);
        }
        const value = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    families = new FamilyService(failingIndex, { legacyClaimWindowMs: 60_000 });
    const ok = async () => ({ deleted: 0 });
    let authDeleted = false;
    const receipt = await runAccountDeletion({
      revenuecat: ok, entitlements: async () => 0, referral: async () => 0, pushTokens: async () => 0, aiQuota: ok,
      consultRequests: async () => 0, waitlist: ok, shares: async () => 0, families: ok, digestOptIn: async () => 0,
      retentionRollup: async () => 0, storageFiles: ok,
      childData: real.childData, userTree: real.userTree,
      authUser: async () => { authDeleted = true; },
    }, "legacy-del", null);
    expect(receipt.complete).toBe(false);
    expect(authDeleted).toBe(false);
    expect(erased).toEqual([]);
    expect((await admin.doc("users/legacy-del/children/kid-ld").get()).exists).toBe(true);
    expect((await admin.doc("users/legacy-del/insights/i1").get()).exists).toBe(false);
    expect((await admin.doc("children/kid-ld/memoryEvents/e1").get()).exists).toBe(true);
    // Once the index answers, the same owner's retry erases the child and completes.
    families = new FamilyService(admin, { legacyClaimWindowMs: 60_000 });
    expect(await families.eraseStanding("legacy-del", "kid-ld")).toBe("erase");
    await real.childData("legacy-del");
    expect(erased).toEqual(["kid-ld"]);
    await real.userTree("legacy-del");
    expect((await admin.doc("users/legacy-del/children/kid-ld").get()).exists).toBe(false);
  });

  it("legacy claim on real createTimes: the creator claims, a later profile for the same id is refused and changes nothing", async () => {
    const { getFirestore } = await import("firebase-admin/firestore");
    const { createFirestoreDeletionOps } = await import("./server/accountDeletion");
    const { createTestConfig } = await import("./testConfig");
    // Initializes the Admin app against the emulator project (as the deletion test does).
    createFirestoreDeletionOps(createTestConfig({ firebaseProjectId: "arbor-rules-test", firestoreDatabaseId: "(default)" }),
      { eraseChild: async () => 0, mayEraseChild: async () => false, pushTokensRemove: async () => undefined, digestOptInRemove: async () => undefined });
    const { FamilyService, LEGACY_FAMILY_ID } = await import("./families/familyService");
    const admin = getFirestore();
    // A pre-OWN-1 child: its creator's profile first, then the child doc in the placeholder family.
    await admin.doc("users/legacy-owner/children/kid-l").set({ id: "kid-l", name: "Synthetic" });
    await admin.doc("children/kid-l").set({ childId: "kid-l", familyId: LEGACY_FAMILY_ID });
    await admin.doc("children/kid-l/memoryEvents/e1").set({ childId: "kid-l", familyId: LEGACY_FAMILY_ID, fact: "Synthetic" });
    // Window 0: the emulator cannot backdate, so "later" here is milliseconds, not days.
    const families = new FamilyService(admin, { legacyClaimWindowMs: 0 });
    const stranger = testEnv.authenticatedContext("legacy-stranger").firestore();
    await assertSucceeds(setDoc(doc(stranger, "users/legacy-stranger/children/kid-l"), { id: "kid-l", name: "Planted" }));
    const strangerFamily = (await families.ensureFamilyForUser("legacy-stranger")).familyId;
    expect(await families.ensureChild(strangerFamily, "kid-l", {}, "legacy-stranger")).toBe(false);
    expect((await admin.doc("children/kid-l").get()).data()?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(await families.ownsChild("legacy-stranger", "kid-l")).toBe(false);
    expect(await families.mayEraseChild("legacy-stranger", "kid-l")).toBe(false);
    const ownerFamily = (await families.ensureFamilyForUser("legacy-owner")).familyId;
    expect(await families.ensureChild(ownerFamily, "kid-l", {}, "legacy-owner")).toBe(true);
    expect((await admin.doc("children/kid-l").get()).data()?.familyId).toBe(ownerFamily);
    expect(await families.ownsChild("legacy-owner", "kid-l")).toBe(true);
    expect(await families.ownsChild("legacy-stranger", "kid-l")).toBe(false);
    expect((await admin.doc("children/kid-l/memoryEvents/e1").get()).exists).toBe(true);
  });

  it("OWN-1: no client reads or writes the legacy 'shared' record (the server owns it)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "legacyShared/kid-s"), { childId: "kid-s", markedAt: "2026-12-01T00:00:00.000Z" });
    });
    const user = testEnv.authenticatedContext("u1").firestore();
    await assertFails(getDoc(doc(user, "legacyShared/kid-s")));
    await assertFails(deleteDoc(doc(user, "legacyShared/kid-s")));
    await assertFails(setDoc(doc(user, "legacyShared/kid-new"), { childId: "kid-new" }));
  });

  it("legacy claim on real createTimes: a collided id stays unclaimed after one of its two accounts is deleted", async () => {
    const { getFirestore } = await import("firebase-admin/firestore");
    const { createFirestoreDeletionOps } = await import("./server/accountDeletion");
    const { createTestConfig } = await import("./testConfig");
    const { FamilyService, LEGACY_FAMILY_ID } = await import("./families/familyService");
    let families: InstanceType<typeof FamilyService> | undefined;
    const erased: string[] = [];
    const real = createFirestoreDeletionOps(
      createTestConfig({ firebaseProjectId: "arbor-rules-test", firestoreDatabaseId: "(default)" }),
      {
        eraseChild: async (_uid, childId) => { erased.push(childId); return 1; },
        mayEraseChild: (uid, childId) => families!.mayEraseChild(uid, childId),
        eraseStanding: (uid, childId) => families!.eraseStanding(uid, childId),
        pushTokensRemove: async () => undefined,
        digestOptInRemove: async () => undefined,
      },
    );
    const admin = getFirestore();
    await admin.doc("users/dup-a/children/kid-dup").set({ id: "kid-dup", name: "Synthetic A" });
    await admin.doc("users/dup-b/children/kid-dup").set({ id: "kid-dup", name: "Synthetic B" });
    await admin.doc("children/kid-dup").set({ childId: "kid-dup", familyId: LEGACY_FAMILY_ID });
    await admin.doc("children/kid-dup/memoryEvents/e1").set({ childId: "kid-dup", familyId: LEGACY_FAMILY_ID, fact: "Synthetic" });
    families = new FamilyService(admin, { legacyClaimWindowMs: 60_000 });
    await real.childData("dup-a");
    await real.userTree("dup-a");
    expect(erased).toEqual([]);
    expect((await admin.doc("users/dup-a/children/kid-dup").get()).exists).toBe(false);
    const bFamily = (await families.ensureFamilyForUser("dup-b")).familyId;
    expect(await families.ensureChild(bFamily, "kid-dup", {}, "dup-b")).toBe(false);
    expect((await admin.doc("children/kid-dup").get()).data()?.familyId).toBe(LEGACY_FAMILY_ID);
    expect(await families.ownsChild("dup-b", "kid-dup")).toBe(false);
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

  it("allows admin SDK bypass in test setup sanity path", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await expect(setDoc(doc(db, "children/admin-created"), { familyId: "f-admin" })).resolves.toBeUndefined();
    });
  });
});
