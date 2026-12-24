import { Icon } from "../ui/Icon";
import "./largePrint.css";

/** Enlarge the actual passage in place. The reader and Studio exit stay live. */
export function LargePrint({ lang, large, onChange }: { lang: "en" | "he"; large: boolean; onChange: (large: boolean) => void }) {
  const label = large
    ? (lang === "he" ? "חזרה לגודל הרגיל" : "Restore text size")
    : (lang === "he" ? "הגדלת הטקסט" : "Larger text");
  return <button type="button" className="book-enlarge" aria-label={label} title={label}
    onClick={() => onChange(!large)}>
    <span aria-hidden="true">{lang === "he" ? "א" : "A"}</span>
    <Icon name={large ? "remove" : "add"} size={16} />
  </button>;
}
