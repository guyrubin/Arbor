import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import PracticeStory, { practiceStories } from "./PracticeStory";
import { ledgerFinishes } from "../../lib/bookReads";

const state = vi.hoisted(() => ({ child: { id: "private-child", age: 5, name: "private-name", note: "send this instruction" }, lang: "en", request: vi.fn() }));
vi.mock("../../context/ArborContext", () => ({ useArbor: () => ({ childProfile: state.child }) }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ firebaseEnabled: false }) }));
vi.mock("../../context/LanguageContext", () => ({ useLanguage: () => ({ uiLang: state.lang }) }));
vi.mock("../kidmode/useKidModeEntry", () => ({ useKidModeEntry: () => ({ request: state.request, step: null }) }));

it.each(["he","en"] as const)("previews eligible %s stories before handoff, excluding family content", lang => {
  state.lang = lang;
  const html = renderToStaticMarkup(<PracticeStory />);
  expect(html).toContain(lang === "he" ? "הענן שהתאפק" : "The Cloud Who Held It In");
  expect(html).toContain(lang === "he" ? 'dir="rtl"' : 'dir="ltr"');
  expect(html).not.toMatch(/private-|send this instruction/);
  const choices = practiceStories(state.child, lang);
  expect(choices.find(x => x.target.book === "cloud-who-held-it-in")?.target)
    .toEqual({ view: "library", together: true, book: "cloud-who-held-it-in" });
  expect(choices.every(x => x.choices.length >= 2 && x.choices.every(Boolean))).toBe(true);
  expect(choices.some(x => x.target.book === "echo-map")).toBe(false);
  expect(practiceStories({ age: 2 }, lang)).toEqual([]);
  expect(state.request).not.toHaveBeenCalled();
});

it("merges equivalent timestamps but preserves real rereads", () => {
  const row = { bookId: "cloud-who-held-it-in", finishedAt: "2026-12-01T16:00:00Z", lang: "he" };
  const replay = { ...row, finishedAt: "2026-12-01T17:00:00+01:00" };
  const reread = { ...row, finishedAt: "2026-12-01T16:02:00Z", lang: "en" };
  expect(ledgerFinishes([row, replay, reread], Date.parse("2026-12-02T00:00:00Z")).map(f => f.row)).toEqual([row, reread]);
});
