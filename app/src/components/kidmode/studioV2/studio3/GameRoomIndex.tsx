import { Armchair, ArrowUp, Blocks, BookOpen, Music2, Search } from "lucide-react";
import { STUDIO3_CAST_CARDS, type Studio3RoomId } from "../../../../lib/studio3Art";
import { studio3Copy } from "./studio3Copy";
import "./gameRoomIndex.css";

// One visual vocabulary from the valley to the room picker and back.
export const ROOM_MARK = { toybox: Blocks, story: BookOpen, sound: Music2, trail: Search, cozy: Armchair } satisfies Record<Studio3RoomId, typeof BookOpen>;

type Language = "en" | "he";

const shortName = {
  en: { toybox: "Toys", story: "Story", sound: "Music", trail: "Trail", cozy: "Cozy" },
  he: { toybox: "צעצועים", story: "סיפור", sound: "מוזיקה", trail: "שביל", cozy: "שלווה" },
} satisfies Record<Language, Record<Studio3RoomId, string>>;

// Move within this picker only. Fragment links would change the app's Back history.
export function moveWithinPicker(button: HTMLButtonElement, targetId: string) {
  const destination = button.closest(".s3-sheet")?.querySelector<HTMLElement>(`#${targetId}`);
  if (!destination) return;
  destination.focus({ preventScroll: true });
  destination.scrollIntoView({ block: "start", inline: "nearest" });
}

/** The picture order follows the locale. Keep native Tab behavior and support
 * spatial keys without moving focus to a different sheet or leaving the app. */
export function roomKeyIndex(key: string, current: number, count: number, lang: Language) {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key !== "ArrowRight" && key !== "ArrowLeft") return null;
  const step = (key === "ArrowRight") === (lang === "en") ? 1 : -1;
  return (current + count + step) % count;
}

export function GameRoomIndex({ sections, lang, make = false }: {
  make?: boolean;
  sections: readonly { room: Studio3RoomId }[];
  lang: Language;
}) {
  if (sections.length < 2) return null;
  const { rooms } = studio3Copy(lang);
  return <nav className="s3-game-index" aria-label={make ? (lang === "he" ? "יצירה לפי חדר" : "Make by room") : (lang === "he" ? "משחקים לפי חדר" : "Games by room")}>
    {sections.map(({ room }, index) => {
      const portal = STUDIO3_CAST_CARDS[room];
      const Mark = ROOM_MARK[room];
      const target = `s3-games-${room}`;
      return <button key={room} type="button" id={`s3-jump-${room}`} aria-controls={target} aria-label={`${shortName[lang][room]} · ${rooms[room].title}`}
        onKeyDown={event => {
          if (event.altKey || event.metaKey || event.ctrlKey) return;
          const next = roomKeyIndex(event.key, index, sections.length, lang);
          if (next === null) return;
          event.preventDefault();
          event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
        }}
        onClick={event => moveWithinPicker(event.currentTarget, target)}>
        <span className="s3-game-index__scene" aria-hidden="true"><Mark size={20} /><img src={portal.src480} style={{ objectPosition: portal.position }} alt="" draggable={false} decoding="async" onError={event => { event.currentTarget.hidden = true; }} /></span>
        <span>{shortName[lang][room]}</span>
      </button>;
    })}
  </nav>;
}

export function ReturnToIndex({ room, lang }: { room: Studio3RoomId; lang: Language }) {
  const target = `s3-jump-${room}`;
  return <button type="button" className="s3-game-return" aria-controls={target}
    aria-label={lang === "he" ? "חזרה לרשימת החדרים" : "Back to room list"}
    onClick={event => moveWithinPicker(event.currentTarget, target)}>
    <ArrowUp size={21} aria-hidden="true" />
  </button>;
}
