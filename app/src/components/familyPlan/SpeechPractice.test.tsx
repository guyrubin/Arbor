import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { EXPRESS_PROMPTS } from "../../practice/playContent";
import SpeechPractice, { nextConversation } from "./SpeechPractice";

it.each(["en", "he"] as const)("offers a parent prompt and adapts within the %s Express bank", lang => {
  const he = lang === "he";
  const html = renderToStaticMarkup(<SpeechPractice lang={lang} />);
  expect(html).toContain(he ? 'dir="rtl"' : 'dir="ltr"');
  expect(html).toContain(he ? "כוח־על" : "superpower");
  expect(html).toContain(he ? "לא עכשיו" : "Not now");
  expect(html).not.toMatch(/<audio|score|ציון|%/);
  for (const prompt of EXPRESS_PROMPTS) {
    const another = nextConversation(prompt, "more");
    const change = nextConversation(prompt, "switch");
    expect(another.id).not.toBe(prompt.id);
    expect(another.kind).toBe(prompt.kind);
    expect(change.kind).not.toBe(prompt.kind);
    for (const item of [another, change]) {
      expect(EXPRESS_PROMPTS).toContain(item);
      expect(he ? item.promptHe : item.prompt).toBeTruthy();
      expect(he ? item.parentTipHe : item.parentTip).toBeTruthy();
    }
  }
});
