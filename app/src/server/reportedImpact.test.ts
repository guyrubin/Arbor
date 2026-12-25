import { expect, it } from "vitest";
import { PRACTICES } from "../content/practices";
import { projectJournal } from "./companionContext";
import { renderFocusJournalBlock, renderVoiceJournalBlock, sanitizeDoseRow } from "../ai/journalContext";

it("keeps a parent's report separate from completion, stale benefit and other children's notes", () => {
  const row = { id: "practice.kid.2026-12-24", practiceId: PRACTICES[0].id, familyImpact:"harder", outcome:"helped" };
  const journal = projectJournal({ childId:"kid", now:Date.parse("2026-12-25T12:00:00Z"), request:null,
    actionLoops:[row,{...row, id:"practice.other.2026-12-24", familyImpact:"easier"}] });
  expect(journal.nightAnswers).toHaveLength(1);
  expect(journal.nightAnswers[0].familyImpact).toBe("harder");
  expect(journal.nightAnswers[0].practiceOutcome).toBeUndefined();
  expect(renderVoiceJournalBlock(null, journal.nightAnswers)).toContain("family impact harder");
  expect(renderFocusJournalBlock(journal)).toContain("family impact: harder");
  expect(sanitizeDoseRow({...row,familyImpact:"arbitrary"})).not.toHaveProperty("familyImpact");
});
