import { bandFor, type AgedChild } from "../../../../../lib/age/forChild";
import { offersForChild } from "../../../../../lib/age/playGate";
import type { Studio3RoomId } from "../../../../../lib/studio3Art";

const ageBands = ["36m", "48m", "60m", "6-8y", "9-12y"] as const;
/** The original arcade set has its own age tags. The legacy and maker offers
 * retain theirs. Only this metadata is needed before a game is opened. */
export const HORIZON = [
  { id: "skyshift", room: "trail", anchor: "path", worldId: "playbank", ageBands },
  { id: "flip-fever", room: "toybox", anchor: "blocks", worldId: "playbank", ageBands },
  { id: "echo-heist", room: "story", anchor: "clay", worldId: "stories", ageBands },
] as const;
export type HorizonId = (typeof HORIZON)[number]["id"];
export function isHorizon(id: string): id is HorizonId {
  return HORIZON.some((game) => game.id === id);
}

export type Pace = "gentle" | "classic" | "expert";

export function horizonPace(child: AgedChild | null | undefined, now?: Date): Pace {
  const band = bandFor(child, now).id;
  return band === "9-12y" ? "expert" : band === "6-8y" ? "classic" : "gentle";
}

// The Trail isn't a preschool room. Assign Skyshift to Toybox at this age,
// never as a fallback for a room a parent switched off. Reuse on restore.
export function horizonRoom(game: typeof HORIZON[number], child: AgedChild | null | undefined, now?: Date) {
  return game.id === "skyshift" && horizonPace(child, now) === "gentle" ? "toybox" : game.room;
}
export function horizonFor(child: AgedChild | null | undefined, rooms: readonly Studio3RoomId[], now?: Date) {
  return offersForChild(HORIZON, child, now).filter(game => rooms.includes(horizonRoom(game, child, now)));
}

export const newGamesLabel = { en: "New games", he: "משחקים חדשים" };

export const horizonCopy = {
  en: {
    skyshift: {
      title: "Skyshift",
      description: "Fly through the gold gates with your hero.",
      instruction: "Tap for lift. Hold to climb and let go to dive.",
    },
    "flip-fever": {
      title: "Flip Fever",
      description: "Land a pancake on the plate or give Chock a hat.",
      instruction: "Tap to flip. Tap again to blow the pancake to the right.",
    },
    "echo-heist": {
      title: "Echo Heist",
      description: "Take the gems home before your shadow catches up.",
      instruction: "Tap a spot to skate there. Bring the gems to the gold circle.",
    },
  },
  he: {
    skyshift: {
      title: "טיסה בשחקים",
      description: "טסים עם הדמות שלנו דרך שערי הזהב.",
      instruction: "מקישים כדי לעלות. לחיצה ארוכה מטפסת, שחרור מוביל לצלילה.",
    },
    "flip-fever": {
      title: "פנקייק באוויר",
      description: "מנחיתים פנקייק בצלחת או על הראש של צ׳וק.",
      instruction: "מקישים כדי להקפיץ. עוד הקשה תעיף את הפנקייק ימינה.",
    },
    "echo-heist": {
      title: "מרדף הצללים",
      description: "מחזירים את היהלומים לפני שהצל משיג אותנו.",
      instruction: "מקישים על יעד כדי לגלוש אליו. מחזירים את היהלומים לעיגול הזהב.",
    },
  },
};
