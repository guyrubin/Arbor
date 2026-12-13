import { useEffect, useRef, useState } from "react";
import { useKidReadAloudMuted } from "./audio/kidAudio";
import { createKidSoundBank, type KidSoundBank } from "./audio/kidSoundBank";
import { STUDIO3_SFX_BASE } from "./studioV2/studio3/studio3Sfx";
import "./storyProp.css";

// The same hand-drawn paper cut-outs travel from shelf to story to keepsake.
// They are always independent of the child's portrait, theme and language.
const ink = "var(--studio-graphite)", paper = "var(--arbor-yellow-wash)", foam = "var(--studio-surface)";
const blue = "var(--arbor-sky-ink)", aqua = "var(--studio-teal)", mint = "var(--studio-teal-soft)";
const red = "var(--arbor-pack-courage)", gold = "var(--arbor-yellow)", leather = "var(--arbor-peach-ink)";
const grass = "var(--arbor-pack-growth)", night = "var(--arbor-ink)", lavender = "var(--arbor-lav)";

const spark = "M0 -7 Q1 -1 6 0 Q1 1 0 7 Q-1 1 -6 0 Q-1 -1 0 -7Z";
function Ripples() {
  return <g fill="none" strokeLinecap="round">
    <path d="M8 77Q20 71 32 77T56 77T80 77T104 77" stroke={foam} strokeWidth="10"/>
    <path d="M9 78Q20 72 32 78T56 78T80 78T104 78" stroke={aqua} strokeWidth="6"/>
    <path d="M24 87H36 M44 89H72 M82 86H94" stroke={mint} strokeWidth="4"/>
  </g>;
}
function Ark() {
  return <g strokeLinejoin="round">
    <path d="M24 46V30L39 16H76L91 30V46Z" fill={paper} stroke={foam} strokeWidth="7"/>
    <path d="M23 45V31H91V45Z" fill={gold}/>
    <path d="M19 31L38 15H76L95 31Z" fill={red} stroke={leather} strokeWidth="3"/>
    <path d="M29 32L40 19H68" stroke={gold} strokeWidth="3" fill="none"/>
    <path d="M35 36V46 M51 36V46 M67 36V46 M83 36V46" stroke={leather} strokeWidth="7"/>
    <path d="M7 39Q54 51 105 39Q96 84 60 81Q20 86 7 39Z" fill={leather} stroke={foam} strokeWidth="6"/>
    <path d="M14 48Q56 58 99 48Q86 82 56 77Q28 80 14 48Z" fill={red}/>
    <path d="M12 45Q55 56 101 45 M26 65Q56 74 87 65" fill="none" stroke={gold} strokeWidth="3"/>
    {[29,48,67,86].map(x => <circle key={x} cx={x} cy={x < 40 || x > 80 ? 57 : 60} r="5" fill={ink} stroke={paper} strokeWidth="2"/>)}
    <Ripples/>
  </g>;
}
function Fish() {
  return <>
    <path d="M9 60C5 30 39 15 63 36Q88 58 86 37Q83 25 68 18Q87 12 95 25Q102 18 108 19Q108 32 98 39C94 70 73 85 43 82Q14 79 9 60Z" fill={blue} stroke={foam} strokeWidth="6" strokeLinejoin="round"/>
    <path d="M12 53C25 28 43 28 66 44Q81 55 95 46Q83 72 57 73Q25 72 12 53Z" fill={aqua}/>
    <path d="M10 55Q44 85 89 58Q76 84 40 81Q15 77 10 55Z" fill={mint}/>
    <path d="M44 58Q47 82 68 72Q64 63 56 58" fill={blue}/>
    <circle cx="28" cy="50" r="5" fill={ink}/><circle cx="27" cy="48" r="1.8" fill={foam}/>
    <path d="M11 57Q21 64 29 59" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none"/>
    <g fill={mint}><circle cx="50" cy="44" r="4"/><circle cx="60" cy="49" r="3"/><circle cx="68" cy="52" r="2"/></g>
    <g stroke={foam} fill={aqua} strokeWidth="3"><circle cx="16" cy="22" r="6"/><circle cx="30" cy="11" r="3"/></g>
  </>;
}
function Riverbank() {
  return <>
    <circle cx="64" cy="40" r="29" fill={gold} stroke={paper} strokeWidth="5"/>
    <path d="M16 59Q37 33 53 44T90 47L99 70H15Z" fill={grass} stroke={paper} strokeWidth="4"/>
    <path d="M56 46C34 62 94 55 82 64Q66 76 94 78H19C12 62 72 68 54 57Q46 51 56 46Z" fill={blue}/>
    <path d="M59 60H68 M47 69H61" stroke={mint} strokeWidth="2" strokeLinecap="round"/>
    <g stroke={paper} strokeWidth="4" strokeLinejoin="round">
      <path d="M23 78Q14 69 11 46Q20 50 24 61Q26 48 39 39Q32 61 33 78Z" fill={aqua}/>
      <path d="M84 76Q83 56 105 38Q104 63 93 76Z" fill={aqua}/>
    </g>
    <path d="M23 64L20 25 M30 60L37 19 M89 70L94 26" stroke={grass} strokeWidth="4"/>
    <path d="M20 33L18 21 M36 26L39 15 M93 36L95 25" stroke={leather} strokeWidth="8" strokeLinecap="round"/>
    <Ripples/>
  </>;
}
function Path() {
  return <>
    <circle cx="56" cy="49" r="43" fill={night} stroke={paper} strokeWidth="5"/>
    <path d="M49 13A19 19 0 1 0 70 38A17 17 0 0 1 49 13Z" fill={gold}/>
    <path d={spark} transform="translate(73 22)" fill={paper}/>
    <path d={spark} transform="translate(26 37) scale(.7)" fill={paper}/>
    <path d={spark} transform="translate(81 41) scale(.5)" fill={paper}/>
    <path d="M13 53Q38 44 58 58Q80 47 99 52A43 43 0 0 1 13 53Z" fill={blue}/>
    <path d="M20 64Q31 54 60 68Q78 58 95 66Q57 115 20 64Z" fill={lavender}/>
    <path d="M56 53C31 66 82 63 58 70Q33 74 32 85Q49 95 68 90C49 79 82 74 71 65C66 60 46 63 56 53Z" fill={paper}/>
  </>;
}
function Pouch() {
  return <>
    <path d="M25 14Q40 8 56 17Q67 7 86 16L74 35Q115 89 57 90Q-3 89 37 35Z" fill={leather} stroke={paper} strokeWidth="6" strokeLinejoin="round"/>
    <path d="M32 17L45 31L41 15L54 23L67 14L64 32L79 17L71 32H41Z" fill={red}/>
    <path d="M41 39Q7 82 56 84Q98 82 70 39L70 56L61 41L57 62L50 40L38 57Z" fill={red}/>
    <path d="M29 66Q32 87 72 78" stroke={paper} strokeWidth="2" strokeDasharray="4 3" fill="none"/>
    <path d="M34 33Q59 37 77 33Q89 14 97 26Q103 42 74 34Q82 42 95 51 M74 35Q89 55 81 66" fill="none" stroke={gold} strokeWidth="5" strokeLinecap="round"/>
    <path d={spark} transform="translate(54 65) scale(1.7)" fill={gold}/>
  </>;
}
function Coat() {
  return <g strokeLinejoin="round">
    <path d="M10 43L25 16L43 11Q57 30 69 11L87 16L102 43L84 53L77 43L84 85Q56 94 28 85L35 43L28 53Z" stroke={paper} strokeWidth="7" fill={red}/>
    <path d="M28 17L40 13L35 38L26 48L15 41Z M85 17L72 13L77 38L86 48L97 41Z" fill={blue}/>
    <path d="M42 14L57 31L70 14L80 81Q56 89 32 81Z" fill={gold}/>
    <path d="M44 29L55 43L68 29L74 80Q55 85 38 80Z" fill={aqua}/>
    <path d="M56 35V86 M31 72Q55 79 81 72 M15 33L31 43 M81 43L97 33" stroke={paper} strokeWidth="5" fill="none"/>
    <path d="M56 37V84" stroke={red} strokeWidth="2"/>
  </g>;
}

const props = {
  "joseph-and-his-brothers": { name: "coat", Art: Coat, sound: "curtain", beat: "call", en: "Swish the coat", he: "להניף את הכתונת" },
  "moses-and-pharaoh": { name: "riverbank", Art: Riverbank, sound: "splash", beat: "victory", en: "Stir the water", he: "להניע את המים" },
  "noahs-ark": { name: "ark", Art: Ark, sound: "wood-2", beat: "growth", en: "Rock the ark", he: "לנדנד את התיבה" },
  "jonah-and-the-great-fish": { name: "fish", Art: Fish, sound: "splash", beat: "fear", en: "Make the fish dive", he: "לצלול עם הדג" },
  "jacob-wrestling-the-angel": { name: "night-path", Art: Path, sound: "harp-e5-1", beat: "fear", en: "Light the stars", he: "להאיר את הכוכבים" },
  "david-and-goliath": { name: "pouch", Art: Pouch, sound: "pillow-3", beat: "consequence", en: "Jiggle the pouch", he: "לנענע את השקיק" },
};
function propFor(id: string) {
  return Object.hasOwn(props, id) ? props[id as keyof typeof props] : undefined;
}

export function StoryProp({ id }: { id: string }) {
  const prop = propFor(id);
  if (!prop) return null;
  return <svg viewBox="0 0 112 100" aria-hidden="true" focusable="false" className="story-prop" data-story-prop={prop.name}>
    <prop.Art/>
  </svg>;
}

/** One optional, replayable action on the matching beat. No save, no score,
 * no speech on top of the narrator and no gate on turning the page. */
export function StoryPropPlay({ id, beat, lang, childId }: { id: string; beat: string; lang: "en" | "he"; childId?: string }) {
  const [turn, setTurn] = useState(0);
  const prop = propFor(id);
  const sound = prop?.beat === beat ? prop.sound : null;
  const muted = useKidReadAloudMuted(childId ?? "");
  const bank = useRef<KidSoundBank | null>(null);
  useEffect(() => {
    if (!childId || !sound || muted) return;
    const channel = createKidSoundBank({ base: STUDIO3_SFX_BASE, lang, foley: [sound] });
    bank.current = channel;
    void channel.load();
    return () => { channel.dispose(); bank.current = null; };
  }, [sound, childId, muted, lang]);
  if (!prop || !sound) return null;
  return <button type="button" className="story-prop-play" aria-label={prop[lang]} onClick={() => {
    setTurn(n => n + 1);
    if (!muted && bank.current?.has(sound)) {
      bank.current.unlock();
      bank.current.stopNotes?.();
      bank.current.play(sound, { part: "book", gain: 0.32 });
    }
  }}>
    <span key={turn} data-playing={turn > 0}><StoryProp id={id}/></span>
    <span className="story-prop-caption">{prop[lang]}</span>
  </button>;
}
