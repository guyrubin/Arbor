import { ArrowUp } from "lucide-react";
import { STUDIO3_CAST_CARDS, type Studio3RoomId } from "../../../../lib/studio3Art";
import { studio3Copy } from "./studio3Copy";
import "./gameRoomIndex.css";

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

export function GameRoomIndex({ sections, lang, make = false }: {
  make?: boolean;
  sections: readonly { room: Studio3RoomId }[];
  lang: Language;
}) {
  if (sections.length < 2) return null;
  const { rooms } = studio3Copy(lang);
  return <nav className="s3-game-index" aria-label={make ? (lang === "he" ? "יצירה לפי חדר" : "Make by room") : (lang === "he" ? "משחקים לפי חדר" : "Games by room")}>
    {sections.map(({ room }) => {
      const portal = STUDIO3_CAST_CARDS[room];
      const target = `s3-games-${room}`;
      return <button key={room} type="button" id={`s3-jump-${room}`} aria-controls={target} aria-label={`${shortName[lang][room]} · ${rooms[room].title}`}
        onClick={event => moveWithinPicker(event.currentTarget, target)}>
        <img src={portal.src480} style={{ objectPosition: portal.position }} alt="" draggable={false} decoding="async" />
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
