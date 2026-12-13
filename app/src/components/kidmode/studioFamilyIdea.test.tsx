import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FamilyIdeaPicker, FamilyIdeaReturn } from "./FamilyIdeaViews";
import { chooseFamilyIdea, familyIdeaCopy, familyIdeaForRooms, familyIdeaIds, takeFamilyIdea } from "./studioFamilyIdea";
import { beginKidSession, currentKidSession, endKidSession, finishHandover, noteKidPlace, planKidSession, plannedKidSession, resetKidSessionForTest } from "./kidSession";
import { KidsStudioHandBackView } from "./KidsStudioHandBackCard";
import { SneakHandBackView } from "./SneakHandBackCard";
import { KidsStudioSheetBody } from "./KidsStudioSheet";
import type { ChildProfile } from "../../types";

vi.mock("./studioV2/StudioCreationResult", () => ({ CreationPreview: () => null }));
vi.mock("../ui/HeroAvatar", () => ({ HeroAvatar: () => null }));

const noop = () => {};
const childId = "synthetic-a";
const scope = JSON.stringify(["test-account", childId]);
const child = (months: number) => ({ id: childId, name: "Sam", age: Math.floor(months / 12), ageMonths: months, ageMonthsAsOf: new Date().toISOString().slice(0, 10) }) as ChildProfile;

afterEach(() => resetKidSessionForTest());

describe("Optional family idea", () => {
  it.each(["en", "he"] as const)("only offers rooms the adult chose in %s, with no age-gate change", (lang) => {
    const sheet = (months: number) => renderToStaticMarkup(<KidsStudioSheetBody child={child(months)} lang={lang} pinSet t={(s) => s} onStart={noop} onSetPin={noop} rooms={["cozy"]} onIdea={noop} />);
    const age5 = sheet(60);
    expect(age5).toContain("data-ks-age-note");
    expect(age5).toContain("data-ks-idea-picker");
    expect(age5).toContain(familyIdeaCopy("quiet", lang).title);
    expect(age5).not.toContain(familyIdeaCopy("goodbye", lang).title);
    expect(age5.match(/data-kids-studio-room=/g)).toHaveLength(3);
    expect(sheet(78)).not.toContain("data-ks-age-note");
    expect(sheet(28)).not.toContain("data-ks-idea-picker");
    const html = renderToStaticMarkup(<FamilyIdeaPicker rooms={["story"]} lang={lang} choice="goodbye" onChange={noop} />);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain(familyIdeaForRooms("goodbye", ["story"], lang)!.play);
  });

  it.each(["en", "he"] as const)("the parent's choice survives the sitting in %s and appears only as an invitation", (lang) => {
    for (const id of familyIdeaIds) {
      planKidSession({ childId, minutes: 10, rooms: ["story"] });
      const plan = plannedKidSession()!;
      chooseFamilyIdea(plan.rooms, scope, id);
      beginKidSession(childId, 0);
      finishHandover(100);
      noteKidPlace("room:story");
      const session = currentKidSession()!;
      expect(JSON.stringify(session)).not.toContain(id);
      expect(takeFamilyIdea([...session.rooms!], scope)).toBeUndefined();
      expect(takeFamilyIdea(session.rooms, scope)).toBe(id);
      expect(takeFamilyIdea(session.rooms, scope)).toBeUndefined();
      const summary = endKidSession(1500)!;
      expect(Object.keys(summary).sort()).toEqual(["childId", "minutes", "places", "startedAt", "timed"]);
      const card = { childId, scope, name: "Sam", minutes: 1, places: 1, made: 0, creation: null, ledgerLine: null, familyIdea: id };
      const regular = renderToStaticMarkup(<KidsStudioHandBackView card={card} lang={lang} status="idle" onKeep={noop} onShare={noop} onClose={noop} />);
      const sneak = renderToStaticMarkup(<SneakHandBackView picture={null} pictureAlt="" label="" reachedLine="" playRealLine="default" familyPrompt={<FamilyIdeaReturn idea={id} lang={lang} />} keepLabel="" shareLabel={null} closeLabel="" onKeep={noop} onShare={noop} onClose={noop} />);
      expect(regular.match(/data-ks-count=/g)).toHaveLength(3);
      expect(sneak).not.toContain("default");
      for (const text of [regular, sneak]) {
        expect(text).toContain(familyIdeaCopy(id, lang).away);
        expect(text).toContain(familyIdeaCopy(id, lang).reflect);
        if (lang === "he") expect(text).toContain('dir="rtl"');
      }
    }
  });

  it("drops stale room choices, switches, skipped prompts and replacement sessions", () => {
    const rooms = ["cozy"] as const;
    chooseFamilyIdea(rooms, scope, "goodbye");
    expect(takeFamilyIdea(rooms, scope)).toBeUndefined();
    chooseFamilyIdea(rooms, scope, "quiet");
    chooseFamilyIdea(rooms, scope, null);
    expect(takeFamilyIdea(rooms, scope)).toBeUndefined();
    chooseFamilyIdea(rooms, scope, "quiet");
    expect(takeFamilyIdea(rooms, "other-account")).toBeUndefined();
    expect(takeFamilyIdea(rooms, scope)).toBeUndefined();
    planKidSession({ childId, minutes: 15, rooms: ["cozy"] });
    chooseFamilyIdea(plannedKidSession()!.rooms, scope, "quiet");
    expect(takeFamilyIdea(beginKidSession("sibling", 0).rooms, scope)).toBeUndefined();
    planKidSession({ childId, minutes: 15, rooms: ["cozy"] });
    expect(takeFamilyIdea(beginKidSession(childId, 0).rooms, scope)).toBeUndefined();
  });
});
