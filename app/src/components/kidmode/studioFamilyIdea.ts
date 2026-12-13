/** A parent's optional invitation for this sitting. No activity history, answer,
 * or generated text. Only enabled rooms can supply a suggestion. */
import type { Studio3RoomId } from "../../lib/studio3Art";

type Language = "en" | "he";
type Words = Record<Language, string>;
interface Idea {
  title: Words;
  places: Partial<Record<Studio3RoomId, Words>>;
  away: Words;
  reflect: Words;
}

const ideas = {
  turns: {
    title: { en: "Taking turns", he: "משחק בתורות" },
    places: {
      toybox: { en: "Pick a toy each. Let one move, then the other.", he: "בחרו צעצוע לכל אחד והזיזו אותם בתורות." },
      story: { en: "Take turns adding a character to an imaginary show.", he: "הוסיפו בתורות דמות להצגה דמיונית." },
      sound: { en: "Tap a beat, then leave a pause for a reply.", he: "הקישו מקצב קצר וחכו למקצב שיענה לו." },
      trail: { en: "Take turns pointing to something hidden along the path.", he: "הצביעו בתורות על משהו שמסתתר לאורך השביל." },
      cozy: { en: "Choose a spot for a toy, then swap roles.", he: "בחרו מקום לצעצוע ואז התחלפו בתפקידים." },
    },
    away: {
      en: "Draw a shape on paper. Ask “What would you add?” Pass the pencil back and forth to make one picture.",
      he: "ציירו צורה על דף ושאלו ״מה נוסיף?״ העבירו את העיפרון ביניכם וציירו יחד תמונה אחת.",
    },
    reflect: { en: "Who might like to start next time?", he: "מי ירצה להתחיל בפעם הבאה?" },
  },
  goodbye: {
    title: { en: "Saying goodbye", he: "רגע של פרידה" },
    places: {
      story: { en: "Imagine a boat setting sail. Choose a wave or a blown kiss.", he: "דמיינו סירה שיוצאת לדרך. בחרו יחד בנפנוף לשלום או בנשיקה באוויר." },
      trail: { en: "Wave goodbye to the boat on the water.", he: "נופפו לשלום לסירה שעל המים." },
      toybox: { en: "Choose a toy and give it a goodbye gesture.", he: "בחרו צעצוע והמציאו יחד תנועת פרידה." },
    },
    away: {
      en: "At the door, ask “Shall we wave or blow a kiss?” Pick one together and say when you’ll see each other again.",
      he: "ליד הדלת שאלו ״ננופף לשלום או נשלח נשיקה באוויר?״ בחרו יחד וספרו מתי תיפגשו שוב.",
    },
    reflect: { en: "Which little goodbye would you like to repeat?", he: "איך תרצו להיפרד בפעם הבאה?" },
  },
  quiet: {
    title: { en: "Winding down", he: "סיום רגוע" },
    places: {
      cozy: { en: "Pick a soft spot for a toy to sleep. Say goodnight together.", he: "בחרו לצעצוע פינה רכה לשינה ואמרו יחד לילה טוב." },
      sound: { en: "Choose a final beat. Wait together as it fades.", he: "בחרו מקצב אחרון וחכו יחד עד שייגמר." },
      story: { en: "Choose a last page to look at together before closing the book.", he: "בחרו עמוד אחרון להתבונן בו יחד לפני שסוגרים את הספר." },
    },
    away: {
      en: "Put the screen away. Ask “Which light shall we turn off?” Let a pointing finger be the answer.",
      he: "הניחו את המסך בצד ושאלו ״איזה אור נכבה?״ אפשר לענות גם בהצבעה.",
    },
    reflect: { en: "What would make the ending feel a little quieter?", he: "מה יכול להפוך את הסיום לשקט יותר?" },
  },
} satisfies Record<string, Idea>;

export type FamilyIdeaId = keyof typeof ideas;
export const familyIdeaIds = Object.keys(ideas) as FamilyIdeaId[];

export function familyIdeaCopy(id: FamilyIdeaId, lang: Language) {
  const idea = ideas[id];
  return { title: idea.title[lang], away: idea.away[lang], reflect: idea.reflect[lang] };
}

export function familyIdeaForRooms(id: FamilyIdeaId, rooms: readonly Studio3RoomId[], lang: Language) {
  const places: Idea["places"] = ideas[id].places;
  const room = (Object.keys(places) as Studio3RoomId[]).find((key) => rooms.includes(key));
  return room ? { room, play: places[room]![lang] } : null;
}

/** planKidSession creates a fresh room list and beginKidSession carries that
 * exact list through the clock updates. A reloaded or replacement sitting
 * cannot inherit a cue, even for the same account with the same room choices.
 * Neither the plan nor the serialized device session holds the parent's idea. */
const choices = new WeakMap<readonly Studio3RoomId[], { scope: string; id: FamilyIdeaId }>();

export function chooseFamilyIdea(rooms: readonly Studio3RoomId[], scope: string | null, id: FamilyIdeaId | null) {
  choices.delete(rooms);
  if (scope && id && familyIdeaForRooms(id, rooms, "en")) choices.set(rooms, { scope, id });
}

export function takeFamilyIdea(rooms: readonly Studio3RoomId[] | null | undefined, scope: string | null): FamilyIdeaId | undefined {
  if (!rooms) return;
  const choice = choices.get(rooms);
  choices.delete(rooms);
  return choice && choice.scope === scope ? choice.id : undefined;
}
