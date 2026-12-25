import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { snapshotWritesConfirmed } from "../../lib/firestoreWrite";
import { PLAN_POSES, PLAN_SHEET_BOOK_ID } from "../../lib/library/plans/planPoses";
import { emptyPlanNarrationDoc } from "../../lib/library/plans/planNarration";
import { useChildLibraryBooks } from "./useChildLibraryBooks";

const state = vi.hoisted(() => ({
  owner: "one", sandbox: false,
  rows: {} as Record<string, { ownerUid?: string; items: unknown[]; pending?: boolean; error?: boolean }>,
}));
vi.mock("../../lib/heroSheetStore", () => ({
  heroSheetOwnerKey: () => state.owner, subscribeHeroSheetOwner: () => () => {},
}));
vi.mock("../../lib/bookAssets", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../lib/bookAssets")>(), bookDocsOnDevice: () => state.sandbox,
}));
vi.mock("../../hooks/useChildCollection", () => ({
  useChildCollection: (_child: string, key: string, opts?: { trackConfirmation?: boolean; acceptCachedNoPendingWrites?: boolean }) => {
    const row = state.rows[key];
    return { ...row, loaded: true, remote: !!row.ownerUid,
      confirmed: !opts?.trackConfirmation || snapshotWritesConfirmed(
        { fromCache: true, hasPendingWrites: !!row.pending }, opts.acceptCachedNoPendingWrites),
    };
  },
}));
const CHILD = "kid1";
const PATTERN = "plan-poo-sit";
const plan = {
  id: `${PATTERN}.${CHILD}`, bookId: `${PATTERN}.${CHILD}`, kind: "plan", pattern: PATTERN, lang: "en",
  stepMenuIds: ["sit-after-meal", "the-box", "just-try"], minutes: 5, time: "after-meal", boxItemIds: ["book"], durationDays: 14,
  approvedAt: new Date().toISOString(), approvedBy: "parent", createdAt: "t", updatedAt: "t", status: "active",
};
const SHEET = "h-0123456789abcdef";
const sheet = {
  id: PLAN_SHEET_BOOK_ID, bookId: PLAN_SHEET_BOOK_ID, sheetId: SHEET, setId: SHEET,
  sheetManifest: { poses: Object.fromEntries(PLAN_POSES.map((p) => [p, { file: `${p}.webp`, aspect: 0.6, footX: 0.5, footW: 0.3 }])) },
  files: PLAN_POSES.map((p) => `hero-sheets/${SHEET}/${p}.webp`), bytes: 1, createdAt: "t0",
};
function Shelf({ id }: { id: string }) {
  const entries = useChildLibraryBooks(id, { age: 5 });
  return <>{entries.map(e => <span key={e.book.id}>{e.stock ? "stock" : e.book.id}{e.narration?.setId}</span>)}</>;
}
const shelf = (id = CHILD) => renderToStaticMarkup(<Shelf id={id} />);

describe("Kids Studio private shelf", () => {
  beforeEach(() => {
    state.owner = "one";
    state.sandbox = false;
    state.rows = {
      bookAssets: { ownerUid: "one", items: [sheet, emptyPlanNarrationDoc(CHILD, PATTERN, "t")] },
      books: { ownerUid: "one", items: [plan] },
    };
  });

  it("preserves acknowledged offline reads while either pending or failed source drops the plan", () => {
    for (const row of Object.values(state.rows)) {
      expect(shelf()).toContain(plan.id);
      row.pending = true;
      expect(shelf()).not.toContain(plan.id);
      expect(shelf()).toContain("stock");
      row.pending = false;
      row.error = true;
      expect(shelf()).not.toContain(plan.id);
      row.error = false;
    }
  });

  it("withholds private books until both source accounts match the live owner", () => {
    state.owner = "two";
    expect(shelf()).not.toContain(plan.id);
    state.rows.bookAssets.ownerUid = "two";
    expect(shelf()).not.toContain(plan.id);
    state.rows.books.ownerUid = "two";
    expect(shelf()).toContain(plan.id);
    state.owner = "signed-out";
    expect(shelf()).not.toContain(plan.id);
  });

  it("rejects a sibling's plan even when the row is otherwise valid", () => {
    expect(shelf()).toContain(plan.id + CHILD);
    expect(shelf("kid2")).not.toContain(plan.id);
  });

  it("drops sibling name audio without hiding the correct plan", () => {
    state.rows.bookAssets.items = [sheet, emptyPlanNarrationDoc("kid2", PATTERN, "t")];
    expect(shelf()).toContain(plan.id);
    expect(shelf()).not.toContain("kid2");
  });

  it("permits local rows only in the sandbox", () => {
    for (const row of Object.values(state.rows)) delete row.ownerUid;
    expect(shelf()).not.toContain(plan.id);
    state.sandbox = true;
    state.owner = "local-sandbox";
    expect(shelf()).toContain(plan.id);
  });
});
