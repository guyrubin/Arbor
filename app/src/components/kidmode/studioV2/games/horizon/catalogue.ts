/** The original arcade set has its own age tags. The legacy and maker offers
 * retain theirs. Only this metadata is needed before a game is opened. */
export const HORIZON = [
  { id: "skyshift", room: "trail", anchor: "path", worldId: "playbank", ageBands: ["9-12y"] },
  { id: "flip-fever", room: "toybox", anchor: "blocks", worldId: "playbank", ageBands: ["9-12y"] },
  { id: "echo-heist", room: "story", anchor: "clay", worldId: "stories", ageBands: ["9-12y"] },
] as const;
export type HorizonId = (typeof HORIZON)[number]["id"];
export function isHorizon(id: string): id is HorizonId {
  return HORIZON.some((game) => game.id === id);
}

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
