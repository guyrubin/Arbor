// Only independent review records belong here. Never derive a stamp from the
// running catalogue, a pilot flag, URL, browser storage or a server response.
// reviewedContent is the literal JSON.stringify(record) captured at review,
// including eligibility, IDs, all eight fields in BOTH languages and play.
// Keep this list empty until catalogue-specific clearance is documented.
export type GuidedApproval = {
  id: string;
  reviewStatus: "approved" | "retired" | "draft";
  reviewedBy: string;
  reviewerRole: string;
  reviewedAt: string;
  reviewDueAt: string;
  evidenceRefs: readonly string[];
  locales: readonly ("en" | "he")[];
  reviewedContent: string;
};
export const guidedApprovals: readonly GuidedApproval[] = [];
