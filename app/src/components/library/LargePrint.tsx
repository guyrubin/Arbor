import { Icon } from "../ui/Icon";
import "./largePrint.css";

/** Enlarge the actual passage in place. The reader and Studio exit stay live. */
export function LargePrint({ lang, large, onChange }: { lang: "en" | "he"; large: boolean; onChange: (large: boolean) => void }) {
  const label = large
    ? (lang === "he" ? "חזרה לגודל הרגיל" : "Restore text size")
    : (lang === "he" ? "הגדלת הטקסט" : "Larger text");
  return <button type="button" className="book-enlarge" aria-label={label} title={label}
    onClick={() => onChange(!large)}><Icon name={large ? "zoom_out" : "zoom_in"} size={24} /></button>;
}
