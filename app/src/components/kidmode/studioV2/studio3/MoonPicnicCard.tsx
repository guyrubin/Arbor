import { labels } from "./moonPicnicCardLabels";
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
  const title = labels[lang].moonPicnic;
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
    ? who + (labels[lang].theMoonInvitedUsWhat)
    : end === "dance"
    ? (labels[lang].theMoonBouncedEverythingIn)
    : end === "dream"
    ? (labels[lang].theMoonTuckedInA)
    : finished
    ? labels[lang].blanket.replace("{items}", props.join(", "))
    : route.length === 0
    ? (labels[lang].ourEmptyBasketIsFloating)
    : labels[lang].basket.replace("{items}", props.join(", "));
  const cue = !together ? "" : end
    ? (labels[lang].letYourPartnerAddOne)
    : finished
    ? (labels[lang].oneMakesAFaceThe)
    : route.length === 0 ? (labels[lang].childPicksGrownUpMakes)
    : route.length === 1 ? (labels[lang].swapGrownUpPicksChild)
    : (labels[lang].pickTogetherAndWhisperYour);
  const choices = options.map(id => ({ id, door: doors.find(d => d.id === id)!, prop: picnicProp(id, lang) }));
  const chooseMode = (pair: boolean) => {
    save({ route: [], together: pair, offset: current.offset + (finished ? 1 : 0) });
    toggle.current?.focus({ preventScroll: true });
  };
  return <div className="s3-picnic" data-picnic="">
    <button type="button" ref={toggle} aria-expanded={expanded} className="s3-picnic__toggle" onClick={() => setExpanded(!expanded)}>
      <Moon size={24} aria-hidden="true" />{title}
      <span>{story ? route.length + " / " + (finished ? route.length : length) : (labels[lang].playAStory)}</span>
    </button>
    {expanded && <div className="s3-picnic__page">
      <div className="s3-picnic__line">
        <div aria-hidden="true" className="s3-picnic__friend" key={end ?? route.length} data-mood={end ?? (route.length ? "wave" : "idle")}>
          <StudioPortrait />
        </div>
        <p aria-live="polite">{line} {cue && <strong>{cue}</strong>}</p>
        <button type="button" aria-label={labels[lang].listen} onClick={() => kidSay(child,
          [line, cue, ...(story ? choices.map(c => c.prop) : [])].filter(Boolean).join(". "), lang)}>
          <Volume2 size={22} aria-hidden="true" />
        </button>
      </div>
      {route.length > 0 && <div className="s3-picnic__basket" aria-hidden="true">
        {route.map(id => <img alt="" key={id} src={studio3Poster(id).toy.src} draggable={false} />)}
      </div>}
      {finished && <div className="s3-picnic__end" role="group" aria-label={labels[lang].chooseAnEnding}>
        <button type="button" aria-pressed={end === "dance"} onClick={() => save({ ...current, route, ending: "dance" })}>{labels[lang].moonDance}</button>
        <button type="button" aria-pressed={end === "dream"} onClick={() => save({ ...current, route, ending: "dream" })}>{labels[lang].tinyDream}</button>
      </div>}
      {end && !same && <button type="button" onClick={() => persist({ ...current, route })}>
        {labels[lang].saveOnThisDeviceReplacing}
      </button>}
      {same && <span role="status">{labels[lang].postcardKeptOnThisDevice}</span>}
      {kept && (!story || same) && <div className="s3-picnic__end">
        {!story && <button type="button" onClick={() => save({ ...kept, together: false, offset: 0 })}>
          {labels[lang].myPostcard}
        </button>}
        <button type="button" onClick={() => remove ? persist(null) : setRemove(true)}>
          {remove ? (labels[lang].deleteFromDevice) : (labels[lang].remove)}
        </button>
        {remove && <button type="button" onClick={() => setRemove(false)}>{labels[lang].cancel}</button>}
      </div>}
      {failure && <span role="alert">{labels[lang].couldnTUpdateThisPostcard}</span>}
      <div className="s3-picnic__choices">
        {!story || finished ? <>
          <button type="button" onClick={() => chooseMode(false)}>{labels[lang].solo}</button>
          <button type="button" onClick={() => chooseMode(true)}><Users size={20} aria-hidden="true" />{labels[lang].together}</button>
        </> : choices.map(({ id, door, prop }) => <button type="button" key={id} onClick={() => {
          save({ ...current, route: [...route, id] }, true);
          door.go();
        }}>
          <img alt="" src={studio3Poster(id).toy.src} draggable={false} />
          <span>{prop}<small>{door.kept ? (labels[lang].myCreation) : door.title}</small></span>
        </button>)}
      </div>
      {story && <button type="button" className="s3-picnic__reset" onClick={() => {
        save(null);
        toggle.current?.focus({ preventScroll: true });
      }}><RotateCcw size={18} aria-hidden="true" />{labels[lang].startOver}</button>}
    </div>}
  </div>;
}
