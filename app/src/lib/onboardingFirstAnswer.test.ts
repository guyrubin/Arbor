/** Arbor 2.0 H10/H11: the tap path's first answer, the three things to notice,
 * the talk path's routine start, and the controller's tap/talk transitions. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProfile } from "../types";
import { translate } from "./i18n";
import { FIRST_TOPICS, FirstRunController, initialFirstRunState, topicChoice, validAbout, firstRunCard, type FirstRunState, type FirstTopic } from "./onboardingFirstRun";
import { firstAnswer, firstNoticePicks, goingKey, talkRoutine, TOPIC_DOMAIN } from "./onboardingFirstAnswer";
import { FIRST_ANSWER_REVIEWS, hasFirstAnswerReview } from "../content/onboardingNoticeRelease";
import { routineToPlan } from "./routineTemplates";
import { routineById } from "./routines";
import { ALL_MILESTONES } from "./milestoneData";

const NOW = new Date("2026-10-09T12:00:00Z");
const tap = (topic: FirstTopic, extra: Partial<FirstRunState> = {}): FirstRunState => {
  const s = initialFirstRunState();
  return { ...s, mode: "tap", name: "Dylan", birthMonth: "2023-06", languages: ["English"], consent: true,
    worry: { ...s.worry, topic, choice: topicChoice(topic), choices: [topicChoice(topic)] }, ...extra };
};
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); vi.stubGlobal("fetch", vi.fn(() => { throw new Error("No network"); })); });
afterEach(() => { expect(globalThis.fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("H11 first answer: existing reviewed content only", () => {
  // H11 (Release 2, G-CLIN lifted): the guard flips deliberately — every topic's "What's often going on" line ships.
  it.each(["en", "he"] as const)("every topic yields an answer with one primary and its listed going line (%s)", lang => {
    expect(FIRST_ANSWER_REVIEWS.size).toBe(FIRST_TOPICS.length);
    for (const topic of FIRST_TOPICS) {
      const answer = firstAnswer(tap(topic), lang, NOW);
      expect(hasFirstAnswerReview(goingKey(topic), NOW)).toBe(true);
      expect(answer.going).toBe(translate(lang, goingKey(topic), { name: "Dylan" }));
      expect(answer.going).not.toMatch(/%|score|behind|ahead|delay|normal|should|עיכוב|ציון|תקין/i);
      if (lang === "he") expect(answer.going!.replace(/Dylan/g, "")).not.toMatch(/[A-Za-z]/);
      expect(answer.steps.length).toBeGreaterThan(0);
      expect(answer.steps.every(step => step.trim().length > 0)).toBe(true);
      expect(translate(lang, answer.primaryKey)).not.toBe(answer.primaryKey);
      // The eyebrow names the age through lib/childAge and the topic; no verdict.
      expect(answer.eyebrow).not.toMatch(/%|score|behind|ahead|delay|עיכוב|ציון/i);
      expect(answer.eyebrow).toContain(translate(lang, `ob.topic.${topic}`, { name: "Dylan" }));
    }
  });
  it("Mornings and Sleep open on the existing routine boards; the keep writes a routine plan", () => {
    const mornings = firstAnswer(tap("mornings"), "en", NOW), sleep = firstAnswer(tap("sleep"), "he", NOW);
    expect(mornings).toMatchObject({ kept: "routine", primaryKey: "ob.answer.routine", title: "Calm morning" });
    expect(mornings.steps).toEqual(routineById("morning").steps.map(step => step.label.en));
    expect(mornings.why).toContain("Dylan");
    expect(sleep.routine?.id).toBe("bedtime"); expect(sleep.steps).toEqual(routineById("bedtime").steps.map(step => step.label.he));
    expect(routineToPlan(mornings.routine!, "en", "Dylan", NOW.getTime()).id).toMatch(/^plan-routine-morning-\d{10,}$/);
  });
  it("Words and Know reuse the first-run card, neutral while its notice review is closed", () => {
    for (const topic of ["words", "know"] as const) {
      const answer = firstAnswer(tap(topic), "en", NOW);
      expect(answer.kept).toBe("card");
      expect(answer.steps).toEqual([translate("en", "elev.journal.compose.ask", { name: "Dylan" })]);
      expect(answer.card.key).toBe(firstRunCard(tap(topic), "en", NOW).key);
    }
    // The existing "one thing they love" ask, reused (no new copy for Know).
    expect(firstAnswer(tap("know"), "en", NOW).title).toBe(translate("en", "elev.lifecycle.loves.title", { name: "Dylan" }));
  });
  it("Big feelings shows a reviewed hard-moment guide with its escalation, or the Feelings fallback", () => {
    const c = new FirstRunController(null, { addChild: async input => ({ ...input, id: "c1" }), updateChild: async () => true, accept: async () => {}, lang: () => "en", now: () => NOW });
    c.setTopic("feelings"); c.edit({ name: "Dylan", birthMonth: "2023-06", languages: ["English"], consent: true });
    return c.next().then(() => {
      const answer = firstAnswer(c.snapshot(), "en", NOW);
      if (c.snapshot().worry.hardMomentId) {
        expect(answer.say).toBeTruthy(); expect(answer.escalation).toBeTruthy(); expect(answer.primaryKey).toBe("ob.answer.before");
      } else expect(answer.steps[0]).toBe(translate("en", "elev.journal.compose.ask", { name: "Dylan" }));
    });
  });
});

describe("H11 three things to notice", () => {
  it("three catalogue items, distinct areas, the topic's area first, nothing invented", () => {
    for (const topic of FIRST_TOPICS) {
      const picks = firstNoticePicks(topic, 40);
      expect(picks).toHaveLength(3);
      expect(new Set(picks.map(pick => pick.domain)).size).toBe(3);
      expect(picks.every(pick => ALL_MILESTONES.includes(pick.milestone))).toBe(true);
      expect(picks[0].domain).toBe(TOPIC_DOMAIN[topic]);
    }
  });
});

describe("H10 the routine start (deterministic sources only)", () => {
  const s = (choices: FirstRunState["worry"]["choices"], words = "") => ({ ...tap("words"), worry: { ...tap("words").worry, choices, choice: choices![0], words } });
  it("body → bedtime; feelings or family → morning; words naming a board; otherwise none", () => {
    expect(talkRoutine(s(["body"]), [], NOW)?.id).toBe("bedtime");
    expect(talkRoutine(s(["family"]), [], NOW)?.id).toBe("morning");
    expect(talkRoutine(s(["thinking"]), [{ kind: "worry", text: "Hard mornings before nursery", keep: true }], NOW)?.id).toBe("morning");
    expect(talkRoutine(s(["thinking"]), [{ kind: "worry", text: "x", domainId: "feelings", keep: true }], NOW)?.id).toBe("morning");
    expect(talkRoutine(s(["thinking"]), [{ kind: "worry", text: "x", domainId: "feelings", keep: false }], NOW)).toBeNull();
    expect(talkRoutine(s(["moving"]), [], NOW)).toBeNull();
  });
});

describe("H10/H11 controller: tap is the default child entry", () => {
  const child = (extra: Partial<ChildProfile> = {}): ChildProfile => ({ id: "c1", name: "Dylan", age: 3, birthMonth: "2023-06", languages: ["English"], challenges: [], strengths: [], schoolContext: "", onboardingComplete: false, ...extra });
  function harness(resume?: ChildProfile) {
    const profiles: ChildProfile[] = resume ? [resume] : [];
    const accept = vi.fn(async () => {});
    const updateChild = vi.fn(async (id: string, patch: Partial<ChildProfile>) => { Object.assign(profiles.find(p => p.id === id)!, patch); return true; });
    const addChild = vi.fn(async (input: Omit<ChildProfile, "id">) => { const c = child(input as Partial<ChildProfile>); profiles.push(c); return c; });
    const c = new FirstRunController(resume, { addChild, updateChild, accept, lang: () => "en", now: () => NOW });
    return { c, profiles, accept, updateChild, addChild };
  }
  it("a new account starts on tap; a topic is required; tap ⇄ talk only on step 1", async () => {
    const h = harness();
    expect(h.c.snapshot()).toMatchObject({ mode: "tap", opening: "child", step: 1 });
    h.c.edit({ name: "Dylan", birthMonth: "2023-06", languages: ["English"], consent: true });
    expect(validAbout(h.c.snapshot(), NOW)).toBe(false);
    h.c.setMode("talk"); expect(validAbout(h.c.snapshot(), NOW)).toBe(true);
    h.c.setMode("tap"); h.c.setTopic("mornings");
    expect(h.c.snapshot().worry).toMatchObject({ topic: "mornings", choice: "feelings", choices: ["feelings"] });
    await h.c.next();
    expect(h.c.snapshot().step).toBe(2);
    expect(h.profiles[0].onboardingDraft).toMatchObject({ mode: "tap", topic: "mornings", step: 2 });
    h.c.setMode("talk"); expect(h.c.snapshot().mode).toBe("tap");
  });
  it("talk starts with no area pre-selected; the topic is fixed once past the first screen", async () => {
    const h = harness();
    h.c.setTopic("mornings"); h.c.setMode("talk");
    // Critic round 1: Mornings → Feelings was derived, never tapped on talk.
    expect(h.c.snapshot().worry).toMatchObject({ choice: "nothing" });
    expect(h.c.snapshot().worry.topic).toBeUndefined(); expect(h.c.snapshot().worry.choices).toBeUndefined();
    h.c.setMode("tap"); h.c.setTopic("sleep");
    h.c.edit({ name: "Dylan", birthMonth: "2023-06", languages: ["English"], consent: true });
    await h.c.next(); h.c.setTopic("words");
    expect(h.c.snapshot().worry.topic).toBe("sleep");
  });
  it("Save it for later completes with no action; a kept card is accepted once", async () => {
    for (const [kept, accepted] of [["none", 0], ["card", 1]] as const) {
      const h = harness();
      h.c.setTopic("words"); h.c.edit({ name: "Dylan", birthMonth: "2023-06", languages: ["English"], consent: true });
      await h.c.next(); await h.c.keepAnswer(kept);
      expect(h.c.snapshot()).toMatchObject({ step: 3, worry: { kept } });
      const card = firstRunCard(h.c.snapshot(), "en", NOW);
      await h.c.finish(card, { accept: h.c.snapshot().worry.kept === "card" });
      expect(h.accept).toHaveBeenCalledTimes(accepted);
      expect(h.profiles[0]).toMatchObject({ onboardingComplete: true, challenges: ["Words"] });
      expect(h.profiles[0].onboardingDraft).toBeUndefined();
    }
  });
  it("a reload resumes a tap draft on tap; a draft from before Arbor 2.0 resumes on talk", () => {
    expect(harness(child({ onboardingDraft: { step: 3, mode: "tap", topic: "sleep", choice: "body", words: "", quote: "", hardMomentId: "", kept: "routine" } })).c.snapshot())
      .toMatchObject({ mode: "tap", step: 3, worry: { topic: "sleep", kept: "routine" } });
    expect(harness(child({ onboardingDraft: { step: 2, choice: "moving", words: "", quote: "", hardMomentId: "" } })).c.snapshot()).toMatchObject({ mode: "talk", step: 2 });
    expect(harness(child({ onboardingDraft: { step: 2, mode: "tap", choice: "moving", words: "", quote: "", hardMomentId: "" } })).c.snapshot().mode).toBe("talk");
  });
});
