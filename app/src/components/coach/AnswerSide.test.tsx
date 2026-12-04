/**
 * S6 (T-Answer-D, T-Answer-System §2) — where the side content of an answer
 * lives (components/coach/AnswerSide.tsx):
 *  - column: in the answer view on a desk it is portalled into the side column,
 *    always shown, named by its title, with What each button makes after it;
 *  - sheet: on a compact surface "See them" opens What Arbor used ALONE in a
 *    Sheet (round 2: no button list, no depth stack);
 *  - in place: elsewhere it is the region "See them" controls, hidden until asked.
 * Closed, the content stays mounted so every supplied line stays in the document.
 * Element-level evidence with the seams mocked; no DOM, focus or layout claim.
 */
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const seams = vi.hoisted(() => ({ compact: false }));
vi.mock("../ui/Sheet", () => ({
  useCompactSurface: () => seams.compact,
  Sheet: function Sheet(props: Record<string, unknown>) { return props.children as React.ReactNode; },
}));
vi.mock("react-dom", async (original) => ({
  ...await original<typeof import("react-dom")>(),
  createPortal: (children: React.ReactNode, target: unknown) => ({ portal: true, children, target }),
}));

import AnswerSide from "./AnswerSide";
import { Sheet } from "../ui/Sheet";

type El = React.ReactElement<Record<string, any>>;
const content = <p data-testid="side-content">What Arbor used</p>;
const makes = <p data-testid="side-makes">What each button makes</p>;
const base = { id: "side-1", toggleId: "see-1", title: "What Arbor used", onClose: vi.fn(), children: content, makes };
const kids = (el: El) => React.Children.toArray(el.props.children as React.ReactNode) as El[];

beforeEach(() => { seams.compact = false; base.onClose.mockClear(); });

describe("AnswerSide — one home for what sits beside the card", () => {
  it("in place (wide, no column): the region See them controls, hidden until asked, content mounted", () => {
    const closed = AnswerSide({ ...base, open: false }) as El;
    expect(closed.type).toBe("div");
    expect(closed.props).toMatchObject({ id: "side-1", role: "region", "aria-labelledby": "see-1", hidden: true, "data-testid": "answer-used" });
    expect(kids(closed).map((k) => k.props["data-testid"])).toEqual(["side-content", "side-makes"]);
    const open = AnswerSide({ ...base, open: true }) as El;
    expect(open.props.hidden).toBe(false);
  });

  it("column (answer view on a desk): portalled into the slot, always shown, named by its title", () => {
    const slot = { nodeType: 1 } as unknown as HTMLElement;
    for (const open of [false, true]) {
      const out = AnswerSide({ ...base, open, slot }) as unknown as { portal: boolean; children: El; target: unknown };
      expect(out.portal).toBe(true);
      expect(out.target).toBe(slot);
      expect(out.children.props).toMatchObject({ id: "side-1", role: "region", "aria-label": "What Arbor used", "data-testid": "answer-used" });
      expect(out.children.props.hidden).toBeUndefined();
      expect(out.children.props.className).toContain("is-column");
      // "listed on the right" moves focus here, so the column takes focus.
      expect(out.children.props.tabIndex).toBe(-1);
      expect(kids(out.children).map((k) => k.props["data-testid"])).toEqual(["side-content", "side-makes"]);
    }
  });

  it("sheet (compact surface): See them opens a Sheet titled What Arbor used, and Close reaches the host", () => {
    seams.compact = true;
    const sheet = AnswerSide({ ...base, open: true }) as El;
    expect(sheet.type).toBe(Sheet);
    expect(sheet.props.open).toBe(true);
    expect(sheet.props.title).toBe("What Arbor used");
    sheet.props.onClose();
    expect(base.onClose).toHaveBeenCalledOnce();
    const inner = sheet.props.children as El;
    expect(inner.props.className).toContain("is-sheet");
    expect(inner.props.children).toBe(content);
    expect(JSON.stringify(Object.keys(inner.props))).not.toContain("makes");
    // Closed on a phone, it stays mounted in place and hidden (no sheet).
    const closed = AnswerSide({ ...base, open: false }) as El;
    expect(closed.type).toBe("div");
    expect(closed.props.hidden).toBe(true);
  });
});
