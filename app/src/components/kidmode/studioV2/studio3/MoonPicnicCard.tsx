import { useEffect, useRef, useState } from "react";
import { Moon, RotateCcw, Users, Volume2 } from "lucide-react";
import { studio3Poster } from "../../../../lib/studio3Art";
import { kidSay } from "../../audio/kidAudio";
import { StudioPortrait } from "../StudioPortrait";
import { keepPostcard, readPostcard, picnicPage, picnicProp, type Picnic, type PicnicBookmark } from "./moonPicnic";
import "./moonPicnic.css";

export interface PicnicDoor { id: string; title: string; kept?: boolean; go: () => void }

export function MoonPicnicCard({ doors, lang, child, name, bookmark }: {
  doors: PicnicDoor[]; lang: "en" | "he"; child: string; name: string | null; bookmark: PicnicBookmark;
}) {
  const he = lang === "he";
  const [story, setStory] = useState<Picnic | null>(() => bookmark.current?.child === child ? bookmark.current.story : null);
  const [expanded, setExpanded] = useState(() => bookmark.current?.child === child && bookmark.current.returning);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const saved = bookmark.current;
    if (saved?.child !== child || !saved.returning) return;
    const frame = requestAnimationFrame(() => {
      saved.returning = false;
      toggle.current?.focus({ preventScroll: true });
      const sheet = toggle.current?.closest<HTMLElement>(".s3-sheet");
      if (sheet && toggle.current) {
        sheet.scrollTop += toggle.current.getBoundingClientRect().top - sheet.getBoundingClientRect().top
          - (sheet.querySelector<HTMLElement>(".s3-sheet__head")?.offsetHeight ?? 0) - 8;
      }
    });
    return () => { cancelAnimationFrame(frame); };
  }, [child, bookmark]);

  const [failure, setFailure] = useState(false);
  const [remove, setRemove] = useState(false);
  const [post, setPost] = useState(() => readPostcard(child, doors.map(d => d.id)));
  const kept = post?.route.every(id => doors.some(d => d.id === id)) ? post : null;
  const current: Picnic = story ?? { route: [], offset: 0, together: false };
  const { route, length, options } = picnicPage(doors.map(d => d.id), current, doors.find(d => d.kept)?.id);
  if (length < 2) return null;
  function save(next: Picnic | null, returning = false) {
    setRemove(false);
    setFailure(false);
    bookmark.current = next ? { child, story: next, returning } : null;
    setStory(next);
  }
  const title = he ? "פיקניק על הירח" : "Moon picnic";
  const who = name ? name + ", " : "";
  const together = current.together;
  const finished = route.length === length || Boolean(current.ending && route.length >= 2 && route.length === current.route.length);
  const end = finished ? current.ending : undefined;
  const same = end && kept?.ending === end && route.join() === kept.route.join();
  const persist = (value: Picnic | null) => {
    setRemove(false);
    const ok = keepPostcard(child, value);
    setFailure(!ok);
    if (ok) setPost(readPostcard(child, doors.map(d => d.id)));
  };
  const props = route.map(id => picnicProp(id, lang));
  const line = !story
    ? who + (he ? "הירח הזמין אותנו לפיקניק! מה ניקח? בכל פעם נבחר משחק ונחזור לכאן." : "The moon invited us! What shall we bring? Pick a game, then come back here.")
    : end === "dance"
    ? (he ? "הירח נתן קפיצה וכל הסל רקד איתו! איזו תנועה נוסיף?" : "The moon bounced. Everything in the basket danced! What move will you add?")
    : end === "dream"
    ? (he ? "הירח התכרבל בשמיכה. מהסל דלף חלום קטן. מה רואים בו?" : "The moon tucked in. A tiny dream floated out of the basket. What do you see in it?")
    : finished
    ? (he ? "הירח פרש שמיכה. מהסל קפצו " + props.join(", ") + "! מי הצחיק את הירח עד שהתגלגל?" : "The moon spread a blanket. Out popped " + props.join(", ") + "! What made the moon laugh so hard it rolled away?")
    : route.length === 0
    ? (he ? "הסל הריק שלנו מרחף! מה נכניס לפני שיעוף?" : "Our empty basket is floating away! What goes in first?")
    : (he ? "בסל שלנו יש " + props.join(", ") + ". מה עוד ניקח?" : "In our basket we have " + props.join(", ") + ". What else shall we pack?");
  const cue = !together ? "" : end
    ? (he ? "עכשיו תור החבר להוסיף משהו לסוף הסיפור." : "Let your partner add one thing to the ending.")
    : finished
    ? (he ? "אחד עושה פרצוף מצחיק והשני צוחק כמו הירח!" : "One makes a face. The other laughs like the moon!")
    : route.length === 0 ? (he ? "תור הילד לבחור. המבוגר ימציא צליל." : "Child picks. Grown-up makes a sound.")
    : route.length === 1 ? (he ? "עכשיו מתחלפים! המבוגר בוחר והילד משמיע צליל." : "Swap! Grown-up picks. Child makes a sound.")
    : (he ? "בחרו יחד ולחשו את הצליל הסודי שלכם." : "Pick together and whisper your secret sound.");
  const choices = options.map(id => ({ id, door: doors.find(d => d.id === id)!, prop: picnicProp(id, lang) }));
  const chooseMode = (pair: boolean) => {
    save({ route: [], together: pair, offset: current.offset + (finished ? 1 : 0) });
    toggle.current?.focus({ preventScroll: true });
  };
  return <div className="s3-picnic" data-picnic="">
    <button type="button" ref={toggle} aria-expanded={expanded} className="s3-picnic__toggle" onClick={() => setExpanded(!expanded)}>
      <Moon size={24} aria-hidden="true" />{title}
      <span>{story ? route.length + " / " + (finished ? route.length : length) : (he ? "סיפור במשחק" : "Play a story")}</span>
    </button>
    {expanded && <div className="s3-picnic__page">
      <div className="s3-picnic__line">
        <div aria-hidden="true" className="s3-picnic__friend" key={end ?? route.length} data-mood={end ?? (route.length ? "wave" : "idle")}>
          <StudioPortrait />
        </div>
        <p aria-live="polite">{line} {cue && <strong>{cue}</strong>}</p>
        <button type="button" aria-label={he ? "להקשיב" : "Listen"} onClick={() => kidSay(child,
          [line, cue, ...(story ? choices.map(c => c.prop) : [])].filter(Boolean).join(". "), lang)}>
          <Volume2 size={22} aria-hidden="true" />
        </button>
      </div>
      {route.length > 0 && <div className="s3-picnic__basket" aria-hidden="true">
        {route.map(id => <img alt="" key={id} src={studio3Poster(id).toy.src} draggable={false} />)}
      </div>}
      {finished && <div className="s3-picnic__end" role="group" aria-label={he ? "בחירת סוף" : "Choose an ending"}>
        <button type="button" aria-pressed={end === "dance"} onClick={() => save({ ...current, route, ending: "dance" })}>{he ? "ריקוד ירח" : "Moon dance"}</button>
        <button type="button" aria-pressed={end === "dream"} onClick={() => save({ ...current, route, ending: "dream" })}>{he ? "חלום קטן" : "Tiny dream"}</button>
      </div>}
      {end && !same && <button type="button" onClick={() => persist({ ...current, route })}>
        {he ? "שמירה במכשיר במקום הגלויה הקודמת" : "Save on this device, replacing any old postcard"}
      </button>}
      {same && <span role="status">{he ? "הגלויה שמורה במכשיר הזה" : "Postcard kept on this device"}</span>}
      {kept && (!story || same) && <div className="s3-picnic__end">
        {!story && <button type="button" onClick={() => save({ ...kept, together: false, offset: 0 })}>
          {he ? "הגלויה שלי" : "My postcard"}
        </button>}
        <button type="button" onClick={() => remove ? persist(null) : setRemove(true)}>
          {remove ? (he ? "למחוק מהמכשיר?" : "Delete from device?") : (he ? "מחיקה" : "Remove")}
        </button>
        {remove && <button type="button" onClick={() => setRemove(false)}>{he ? "ביטול" : "Cancel"}</button>}
      </div>}
      {failure && <span role="alert">{he ? "לא הצלחנו לעדכן את הגלויה במכשיר הזה." : "Couldn’t update this postcard on this device."}</span>}
      <div className="s3-picnic__choices">
        {!story || finished ? <>
          <button type="button" onClick={() => chooseMode(false)}>{he ? "לבד" : "Solo"}</button>
          <button type="button" onClick={() => chooseMode(true)}><Users size={20} aria-hidden="true" />{he ? "ביחד" : "Together"}</button>
        </> : choices.map(({ id, door, prop }) => <button type="button" key={id} onClick={() => {
          save({ ...current, route: [...route, id] }, true);
          door.go();
        }}>
          <img alt="" src={studio3Poster(id).toy.src} draggable={false} />
          <span>{prop}<small>{door.kept ? (he ? "היצירה שלי" : "My creation") : door.title}</small></span>
        </button>)}
      </div>
      {story && <button type="button" className="s3-picnic__reset" onClick={() => {
        save(null);
        toggle.current?.focus({ preventScroll: true });
      }}><RotateCcw size={18} aria-hidden="true" />{he ? "מהתחלה" : "Start over"}</button>}
    </div>}
  </div>;
}
