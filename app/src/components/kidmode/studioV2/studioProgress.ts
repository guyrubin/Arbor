// @icon-font-ignore — data-only checkpoint identifiers and copy; no icon rendering.
import { useChildCollection } from "../../../hooks/useChildCollection";
export const STUDIO_QUEST_ID = "calm-corner-v1";
export const QUEST_STEPS = ["spot", "pillows", "lights", "pause"] as const;
export type QuestStep = typeof QUEST_STEPS[number];
export const QUEST_CHOICES = { spot: ["left", "middle", "right"], pillows: ["pillow", "blanket"], lights: ["lamp", "daylight"], pause: ["quiet", "look"] } as const;
export type QuestChoice = typeof QUEST_CHOICES[QuestStep][number];
export interface StudioQuestCheckpoint { id: string; questId: typeof STUDIO_QUEST_ID; step: QuestStep; choice: QuestChoice }
export function checkpointChoice(items: readonly unknown[], step: QuestStep): QuestChoice | undefined {
  // A malformed local snapshot may contain duplicate deterministic ids.
  // Harmless identical duplicates may resume; conflicting/invalid rows fail
  // closed instead of letting array order invent a saved choice.
  const rows = items.filter(item => item !== null && typeof item === "object"
    && (item as StudioQuestCheckpoint).id === `${STUDIO_QUEST_ID}:${step}`) as StudioQuestCheckpoint[];
  const first = rows[0];
  if (!first || first.questId !== STUDIO_QUEST_ID || first.step !== step
    || !(QUEST_CHOICES[step] as readonly string[]).includes(first.choice ?? "")) return undefined;
  return rows.every(row => row.questId === STUDIO_QUEST_ID && row.step === step
    && row.choice === first.choice) ? first.choice : undefined;
}
export function checkpointSteps(items: readonly unknown[]): QuestStep[] {
  const out: QuestStep[] = [];
  for (const step of QUEST_STEPS) { if (!checkpointChoice(items, step)) break; out.push(step); }
  return out;
}
/** Four fixed child-owned docs. No dates, expiry, activity score or second store.
 * Default cached snapshots remain usable offline; error fallback cannot write. */
export function useStudioQuestProgress(childId: string) {
  const store = useChildCollection<StudioQuestCheckpoint>(childId, "studioQuestProgress", { trackConfirmation: true, acceptCachedNoPendingWrites: true });
  const steps = checkpointSteps(store.items);
  // A later checkpoint is not a visible choice until all earlier steps exist.
  // An account/child switch also retires a stale confirmation before reward egress.
  const choices = Object.fromEntries(steps.map(step => [step, checkpointChoice(store.items, step)])) as Partial<Record<QuestStep, QuestChoice>>;
  const confirmed = store.confirmed && store.isCurrent();
  return {
    steps, choices,
    confirmed, completed: confirmed && steps.length === QUEST_STEPS.length, loaded: store.loaded, isCurrent: store.isCurrent,
    async advance(choice?: QuestChoice) {
      if (!store.loaded || !store.confirmed || !store.isCurrent()) throw new Error("Quest scope or confirmation changed");
      const step = QUEST_STEPS[steps.length];
      if (!step) return;
      if (!choice || !(QUEST_CHOICES[step] as readonly string[]).includes(choice)) throw new Error("Choose an item");
      await store.upsert({ id: `${STUDIO_QUEST_ID}:${step}`, questId: STUDIO_QUEST_ID, step, choice }, { requireAcknowledgement: true });
    },
  };
}
export const studioQuestText = {
  en: { title: "A cozy corner", intro: "Make a little place of your own. You can leave and return.", steps: ["Choose a cozy spot", "Add something soft", "Choose a light", "Take a little pause"], done: "Your cozy corner is ready", ending: "You made a place of your own.", home: "My sky", saving: "Keeping your corner…", pending: "Checking that your corner was kept. You can return when connected.", error: "Your corner could not be saved. You can try again.", loading: "Opening your corner…" },
  he: { title: "פינה נעימה", intro: "ניצור מקום קטן משלנו. אפשר לצאת ולחזור.", steps: ["בוחרים מקום נעים", "מוסיפים משהו רך", "בוחרים אור", "עוצרים לרגע"], done: "הפינה הנעימה שלי מוכנה", ending: "יצרנו מקום קטן משלנו.", home: "השמיים שלי", saving: "שומרים את הפינה…", pending: "בודקים שהפינה נשמרה. אפשר לחזור כשיש חיבור.", error: "לא הצלחנו לשמור את הפינה. אפשר לנסות שוב.", loading: "פותחים את הפינה…" },
};
export const questChoiceText: Record<"en" | "he", Record<QuestChoice, string>> = {
  en: { left: "Left corner", middle: "In the middle", right: "Right corner", pillow: "A soft pillow", blanket: "A little blanket", lamp: "A warm lamp", daylight: "Window light", quiet: "A quiet moment", look: "Look around my corner" },
  he: { left: "פינה משמאל", middle: "באמצע", right: "פינה מימין", pillow: "כרית רכה", blanket: "שמיכה קטנה", lamp: "מנורה חמימה", daylight: "אור מהחלון", quiet: "רגע שקט", look: "להביט בפינה שלי" },
};
/** The creations page's own lines. Its name is studioCopy(lang).collection (one key, KS3-I A4). */
export const studioCollectionText = {
  en: { home: "My sky", empty: "A place for things you make and stories you read.", book: "A story keepsake", unknown: "A keepsake to remember", loading: "Opening your collection…", firstTitle: "Your first keepsake is waiting.", firstSteps: ["Choose a story or a craft", "Finish the story or keep your work", "Find it here once it’s saved"], firstMake: "Let’s make something", firstHome: "Go to my sky" },
  he: { home: "השמיים שלי", empty: "מקום לדברים שיצרנו ולסיפורים שקראנו.", book: "מזכרת מסיפור", unknown: "מזכרת ששומרים", loading: "פותחים את האוסף…", firstTitle: "המזכרת הראשונה שלי מחכה.", firstSteps: ["בוחרים סיפור או יצירה", "מסיימים את הסיפור או שומרים את היצירה", "אחרי השמירה, המזכרת מחכה כאן"], firstMake: "בואו ניצור משהו", firstHome: "לשמיים שלי" },
};
