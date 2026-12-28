/**
 * The painting of each Together card. A picture names the thing it
 * stands on: a routine's own form, else the form of the area the card already
 * names in words. Decorative identity only: it never reads a count, a tick or
 * an answer. Two cards side by side never wear the same picture while another
 * form of the same area is free.
 */
import type { DomainId } from "../../lib/domains/registry";
import { DOMAIN_ART, EMPTY_ART, GUIDANCE_ART, SHELF_ART, TOGETHER_ART, type ParentArt } from "../../lib/parentArt";
import { guideArtFiles, type GuideTopic } from "../../lib/guideArt";

const guide = (topic: GuideTopic): ParentArt => {
  const [small, large] = guideArtFiles(topic);
  return { src: small, srcSet: `${small} 1x, ${large} 2x`, width: 480, height: 270 };
};

/** The guides' own painting for that moment of the day; its thing stands at the picture's right (togetherFrame.css crops to it). */
const ROUTINE_FORM: Readonly<Record<string, ParentArt>> = {
  morning: guide("mornings"),
  goodbye: guide("drop-off"),
  reconnect: TOGETHER_ART,
  nap: SHELF_ART.sleep,
  tidy: guide("tidy-up"),
  screens: guide("screens"),
  meal: guide("meals"),
  gratitude: SHELF_ART.family,
  bedtime: guide("bedtime"),
  potty: DOMAIN_ART.body,
  checkup: SHELF_ART.hands,
  calm: guide("calm-corner"),
};

/** A routine's form (a routine made from an answer wears Together's own). */
export function routineForm(routineId: string | null): ParentArt {
  return (routineId && ROUTINE_FORM[routineId]) || TOGETHER_ART;
}

/** Each area's own form first, then its near relatives for a second and third card of the same area. */
const AREA_FORMS: Readonly<Record<DomainId, readonly ParentArt[]>> = {
  talking: [DOMAIN_ART.talking, EMPTY_ART.learn, TOGETHER_ART, EMPTY_ART.journal, guide("sharing")],
  moving: [DOMAIN_ART.moving, guide("outdoor-play"), EMPTY_ART.weekly, EMPTY_ART.plans, guide("siblings")],
  hands: [DOMAIN_ART.hands, guide("tidy-up"), SHELF_ART.food, EMPTY_ART.plans, EMPTY_ART.weekly],
  thinking: [DOMAIN_ART.thinking, EMPTY_ART.plans, EMPTY_ART.journal, EMPTY_ART.learn, SHELF_ART.play],
  playing: [DOMAIN_ART.playing, TOGETHER_ART, EMPTY_ART.weekly, guide("outdoor-play"), SHELF_ART.moving],
  feelings: [DOMAIN_ART.feelings, guide("calm-corner"), EMPTY_ART.portrait, EMPTY_ART.plans, guide("outdoor-play")],
  body: [DOMAIN_ART.body, SHELF_ART.sleep, SHELF_ART.food, EMPTY_ART.weekly, GUIDANCE_ART],
  family: [DOMAIN_ART.family, guide("siblings"), TOGETHER_ART, GUIDANCE_ART, guide("sharing")],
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
