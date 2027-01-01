import { Armchair, ArrowUp, Blocks, BookOpen, Music2, Search } from "lucide-react";
import { STUDIO3_WORLD_TOYS, type Studio3RoomId } from "../../../../lib/studio3Art";
import { studio3Copy } from "./studio3Copy";
import "./gameRoomIndex.css";

// One mark per world, for the places that show no toy.
export const ROOM_MARK = { toybox: Blocks, story: BookOpen, sound: Music2, trail: Search, cozy: Armchair } satisfies Record<Studio3RoomId, typeof BookOpen>;

type Language = "en" | "he";

export const ROOM_SHORT = {
  en: { toybox: "Toys", story: "Story", sound: "Music", trail: "Trail", cozy: "Cozy" },
  he: { toybox: "צעצועים", story: "סיפור", sound: "מוזיקה", trail: "שביל", cozy: "נעים" },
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
      const Mark = ROOM_MARK[room];
      const target = `s3-games-${room}`;
      return <button key={room} type="button" data-world={room} id={`s3-jump-${room}`} aria-controls={target} aria-label={`${ROOM_SHORT[lang][room]} · ${rooms[room].title}`}
        onKeyDown={event => {
          if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.defaultPrevented) return;
          // Enter still reads the heading. Down goes straight to a playable
          // poster, including short games, in the already-filtered room.
          if (event.key === "ArrowDown") {
            const section = event.currentTarget.closest(".s3-sheet")?.querySelector(`[data-studio3-sheet-room="${room}"]`);
            const first = section?.querySelector<HTMLButtonElement>("button.s3-tile:enabled");
            if (!first) return;
            event.preventDefault();
            first.focus({ preventScroll: true });
            first.scrollIntoView({ block: "nearest", inline: "nearest" });
            return;
          }
          const next = roomKeyIndex(event.key, index, sections.length, lang);
          if (next === null) return;
          event.preventDefault();
          event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
        }}
        onClick={event => moveWithinPicker(event.currentTarget, target)}>
        <span className="s3-game-index__scene" aria-hidden="true"><Mark size={20} /><img src={STUDIO3_WORLD_TOYS[room].src} alt="" draggable={false} decoding="async" onError={event => { event.currentTarget.hidden = true; }} /></span>
        <span>{ROOM_SHORT[lang][room]}</span>
      </button>;
    })}
  </nav>;
}

export function ReturnToIndex({ room, lang }: { room: Studio3RoomId; lang: Language }) {
  const target = `s3-jump-${room}`;
  return <button type="button" className="s3-game-return" data-world={room} aria-controls={target}
    aria-label={lang === "he" ? "חזרה לרשימת החדרים" : "Back to room list"}
    onClick={event => moveWithinPicker(event.currentTarget, target)}>
    <ArrowUp size={21} aria-hidden="true" />
  </button>;
}
