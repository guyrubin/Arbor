/**
 * The Living Forms picture of each Together card. A picture names the thing it
 * stands on: a routine's own form, else the form of the area the card already
 * names in words. Decorative identity only: it never reads a count, a tick or
 * an answer. Two cards side by side never wear the same picture while another
 * form of the same area is free.
 */
import type { DomainId } from "../../lib/domains/registry";
import { DOMAIN_ART, EMPTY_ART, GUIDANCE_ART, SHELF_ART, TOGETHER_ART, type ParentArt } from "../../lib/parentArt";
import type { TogetherTab } from "./togetherFrameModel";

/** The same form the guides use for that moment of the day (bedtime's crescent, the drop-off arch). */
const ROUTINE_FORM: Readonly<Record<string, ParentArt>> = {
  morning: EMPTY_ART.plans,
  goodbye: SHELF_ART.family,
  reconnect: TOGETHER_ART,
  nap: SHELF_ART.sleep,
  tidy: SHELF_ART.hands,
  screens: EMPTY_ART.learn,
  meal: SHELF_ART.food,
  gratitude: SHELF_ART.words,
  bedtime: SHELF_ART.sleep,
  potty: DOMAIN_ART.body,
  checkup: EMPTY_ART.portrait,
  calm: SHELF_ART.feelings,
};

/** A routine's form (a routine made from an answer wears Together's own). */
export function routineForm(routineId: string | null): ParentArt {
  return (routineId && ROUTINE_FORM[routineId]) || TOGETHER_ART;
}

/** Each area's own form first, then its near relatives for a second and third card of the same area. */
const AREA_FORMS: Readonly<Record<DomainId, readonly ParentArt[]>> = {
  talking: [DOMAIN_ART.talking, EMPTY_ART.learn, TOGETHER_ART],
  moving: [DOMAIN_ART.moving, EMPTY_ART.weekly, GUIDANCE_ART],
  hands: [DOMAIN_ART.hands, EMPTY_ART.plans, EMPTY_ART.learn],
  thinking: [DOMAIN_ART.thinking, EMPTY_ART.journal, EMPTY_ART.learn],
  playing: [DOMAIN_ART.playing, TOGETHER_ART, EMPTY_ART.weekly],
  feelings: [DOMAIN_ART.feelings, EMPTY_ART.portrait, EMPTY_ART.learn],
  body: [DOMAIN_ART.body, EMPTY_ART.portrait, EMPTY_ART.weekly],
  family: [DOMAIN_ART.family, TOGETHER_ART, EMPTY_ART.learn],
};

/** One form per card, in order: the card's own when it names one, else the first free form of its first area. */
export function cardForms(cards: readonly { form?: ParentArt; areas: readonly DomainId[] }[]): ParentArt[] {
  const used = new Set<string>();
  return cards.map((card) => {
    const options = [...(card.form ? [card.form] : []), ...AREA_FORMS[card.areas[0] ?? "family"]];
    const pick = options.find((o) => !used.has(o.src)) ?? options[0];
    used.add(pick.src);
    return pick;
  });
}

/** The picture on each view's door at the foot of the page. */
export const TAB_FORM: Readonly<Record<TogetherTab, ParentArt>> = {
  routines: EMPTY_ART.plans,
  play: SHELF_ART.play,
  stories: EMPTY_ART.journal,
  programs: SHELF_ART.school,
};
