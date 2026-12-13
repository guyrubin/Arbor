import { useEffect, useRef, useState } from 'react';
import { Check, Droplet, Triangle, Star, Flower2, LampFloor, LibraryBig, Moon, Panda, Pause, Play, RectangleHorizontal, RectangleVertical, ShoppingBasket, Sprout, Sun } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { onKidHush, useKidReadAloudMuted } from '../audio/kidAudio';
import { createGardenAudio } from './games/adventures/gardenAudio';
import { createBandEngine } from './games/adventures/heroBandAudio';
import { HERO_BAND_COPY } from './games/adventures/heroBandCopy';
import { BAND_GLYPHS } from './games/adventures/heroBandGlyphs';
import { BAND_MOVES, LOOP_STEPS } from './games/adventures/heroBandRules';
import { StudioPlayHero } from './StudioPlayHero';
import { CREATION_ACTIVITY, useStudioCreations, useStudioCreationSaveStates, type StudioCreation } from './studioCreations';
import { kidSessionCopy } from '../kidSessionCopy';
import type { StudioActivityId } from './studioCatalog';
import { StudioMakerPreview, isMakerCreation } from './StudioMakerArt';
import { CornerPicture } from './games/cornerArt';
import { studioNextFlagOn } from './studioNextFlag';
import { BOTTLE_LAB_COPY } from './games/makers/bottleLab/bottleLabCopy';
import { MEND_BOWL_COPY } from './games/makers/mendBowl/mendBowlCopy';
import { STITCH_GARDEN_COPY } from './games/makers/stitchGarden/stitchGardenCopy';
// The keepsake's play button is the Studio's own button (studioGame.css), on the keepsakes page too.
import './studioGame.css';
import './studioCreations.css';

export const CORNER_GLYPHS = { cushion: RectangleHorizontal, plant: Sprout, books: LibraryBig, lamp: LampFloor, blanket: RectangleVertical, panda: Panda, flowers: Flower2, basket: ShoppingBasket };
const NOTE_GLYPHS = [Star, Droplet, Triangle];
export { CREATION_ACTIVITY };
const COPY = {
  en: { corner: 'Your little world', melody: 'Your own tune', dance: HERO_BAND_COPY.en.keep, bowl: MEND_BOWL_COPY.en.keep, textile: STITCH_GARDEN_COPY.en.keep, bottle: BOTTLE_LAB_COPY.en.keep, keeping: 'Keeping your creation…', kept: 'In your collection', error: 'Your creation is still here. Saving did not finish.', retry: 'Try saving again', play: 'Play my tune', pause: 'Pause', quiet: 'Follow the shapes with sound off.', show: 'Show someone what you made. Can they play it with you?', remix: 'Open and remix', title: 'Things I made', unavailable: 'The sound could not play. You can follow the shapes.' },
  he: { corner: 'העולם הקטן שלי', melody: 'המנגינה שלי', dance: HERO_BAND_COPY.he.keep, bowl: MEND_BOWL_COPY.he.keep, textile: STITCH_GARDEN_COPY.he.keep, bottle: BOTTLE_LAB_COPY.he.keep, keeping: 'שומרים את היצירה…', kept: 'באוסף שלי', error: 'היצירה עדיין כאן. השמירה לא הושלמה.', retry: 'לנסות לשמור שוב', play: 'לנגן את המנגינה שלי', pause: 'לעצור', quiet: 'אפשר לעקוב אחרי הצורות כשהצליל כבוי.', show: 'אפשר להראות למישהו מה יצרנו. אולי תנסו יחד?', remix: 'לפתוח וליצור גרסה חדשה', title: 'דברים שיצרתי', unavailable: 'לא הצלחנו להשמיע צליל. אפשר לעקוב אחרי הצורות.' },
};
export function CreationPreview({ creation, childId }: { creation: StudioCreation; childId: string }) {
  const { uiLang } = useLanguage(); const lang = uiLang === 'he' ? 'he' : 'en'; const w = COPY[lang];
  // KS3 E2: the corner's recap draws the very things that were placed (the original builder keeps its glyphs).
  const pictures = studioNextFlagOn();
  const muted = useKidReadAloudMuted(childId);
  const [lit, setLit] = useState(-1), [playing, setPlaying] = useState(false), [unavailable, setUnavailable] = useState(false);
  const audio = useRef<ReturnType<typeof createGardenAudio> | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const band = useRef<ReturnType<typeof createBandEngine> | null>(null);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; audio.current?.stop(); band.current?.stop(); setLit(-1); setPlaying(false); };
  const stopRef = useRef(stop); stopRef.current = stop;
  useEffect(() => {
    const instance = createGardenAudio(); audio.current = instance;
    const engine = createBandEngine(); band.current = engine;
    const unsubscribe = onKidHush(() => stopRef.current());
    const hidden = () => { if (document.visibilityState === 'hidden') stopRef.current(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { timers.current.forEach(clearTimeout); instance.dispose(); engine.dispose(); band.current = null; unsubscribe(); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  useEffect(() => { if (muted) stopRef.current(); }, [muted]);
  const play = () => {
    stop();
    if (creation.kind === 'dance') {
      setPlaying(true);
      const sounding = band.current?.start({ tempo: creation.tempo, loop: () => creation.moves, steps: LOOP_STEPS, onStep: step => setLit(step), onEnd: () => { setLit(-1); setPlaying(false); } }) ?? false;
      setUnavailable(!muted && !sounding); return;
    }
    if (creation.kind !== 'melody') return; setPlaying(true);
    const scheduled = audio.current?.sequence(creation.notes, creation.tempo) ?? false;
    setUnavailable(!muted && !scheduled);
    creation.notes.forEach((note, index) => {
      const strike = () => setLit(index);
      if (index === 0) strike(); else timers.current.push(setTimeout(strike, index * creation.tempo));
    });
    timers.current.push(setTimeout(stop, creation.notes.length * creation.tempo));
  };
  return <div className="studio-creation" data-creation={creation.kind}>
    <h3>{w[creation.kind]}</h3>
    {isMakerCreation(creation) ? <StudioMakerPreview creation={creation} /> : creation.kind === 'corner' ? <div className="studio-creation-room" data-light={creation.light} data-scene={creation.scene} data-pictures={pictures || undefined} role="img" aria-label={w.corner}>
      {creation.layout.map((object, index) => { const Glyph = object && !pictures ? CORNER_GLYPHS[object] : null; return <span key={index} data-object={object ?? 'empty'}>{object && pictures ? <CornerPicture object={object} className="studio-creation-thing" /> : Glyph && <Glyph aria-hidden="true" strokeWidth={1.5} />}</span>; })}
    </div> : creation.kind === 'dance' ? <>
      <StudioPlayHero size={120} pose={lit >= 0 && creation.moves[lit] !== null ? BAND_MOVES[creation.moves[lit]!].pose : 'idle'} kick={lit + 1} />
      <div className="studio-creation-notes studio-creation-dance" aria-label={w.dance}>{creation.moves.map((move, index) => { const Glyph = move === null ? null : BAND_GLYPHS[move]; return <span key={index} data-move={move ?? 'none'} data-lit={index === lit}>{Glyph && <Glyph aria-hidden="true" />}<span className="sr-only">{move === null ? HERO_BAND_COPY[lang].empty : HERO_BAND_COPY[lang].moves[move]}</span></span>; })}</div>
      <button type="button" className="studio-game-button-v2" onClick={playing ? stop : play}>{playing ? <Pause size={20} /> : <Play size={20} />}{playing ? HERO_BAND_COPY[lang].stop : HERO_BAND_COPY[lang].play}</button>
      {(muted || unavailable) && <p role="status">{muted ? HERO_BAND_COPY[lang].quiet : HERO_BAND_COPY[lang].unavailable}</p>}
    </> : <>
      <div className="studio-creation-notes" aria-label={w.melody}>{creation.notes.map((note, index) => { const Glyph = NOTE_GLYPHS[note]; return <span key={index} data-note={note} data-lit={index === lit}><Glyph aria-hidden="true" /><span className="sr-only">{note + 1}</span></span>; })}</div>
      <button type="button" className="studio-game-button-v2" onClick={playing ? stop : play}>{playing ? <Pause size={20} /> : <Play size={20} />}{playing ? w.pause : w.play}</button>
      {(muted || unavailable) && <p role="status">{muted ? w.quiet : w.unavailable}</p>}
    </>}
  </div>;
}

export function StudioCreationResult({ creation, childId }: { creation: StudioCreation; childId: string }) {
  const { uiLang } = useLanguage(); const w = COPY[uiLang === 'he' ? 'he' : 'en'];
  const store = useStudioCreations(childId);
  const [status, setStatus] = useState<'saving' | 'saved' | 'error'>('saving');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!store.loaded) return;
    let active = true; setStatus('saving');
    // The write itself advances the collection receipt. Checking the old read
    // receipt here would leave a successful local save stuck at "keeping".
    void store.save(creation).then(() => { if (active) setStatus('saved'); }, () => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [store.loaded, store.error, childId, creation, retry]);
  return <div className="studio-creation-result">
    <CreationPreview creation={creation} childId={childId} />
    <p className="studio-creation-receipt" role="status">{status === 'saved' && <Check size={18} aria-hidden="true" />}{status === 'saved' ? w.kept : status === 'saving' ? w.keeping : w.error}</p>
    {status === 'error' && <button type="button" className="studio-game-button-v2" onClick={() => setRetry(value => value + 1)}>{w.retry}</button>}
    <p>{w.show}</p>
  </div>;
}
/** KS3-I A6: the child's creations as tiles of the My creations picture grid (one grid with the
 *  souvenirs): each is its own picture, with its remix button. */
export function StudioCreationTiles({ childId, onActivity, canPlay }: { childId: string; canPlay?: (id: StudioActivityId) => boolean; onActivity: (id: StudioActivityId) => void }) {
  const { uiLang } = useLanguage(); const lang = uiLang === 'he' ? 'he' : 'en'; const w = COPY[lang];
  const store = useStudioCreations(childId);
  // KS-09 "I made": each card says whether IT is kept — Saved only once the store reads it back,
  // Saving… while its own write is pending, Not saved when its write or the store failed (the
  // creation stays here). A plain label, not a live region: one per card would be read in a burst.
  const saveOf = useStudioCreationSaveStates(childId);
  const chips = kidSessionCopy(lang).shelves;
  return <>{store.items.map(item => <li key={item.id} className="studio-keepsakes__creation" data-studio-creation={item.creation.kind}>
    {(() => { const save = saveOf(item.creation.kind); return <span className="studio-keepsakes__chip" data-studio-save={save}>{save === 'saved' && <Check size={14} aria-hidden="true" />}{save === 'saved' ? chips.saved : save === 'saving' ? chips.saving : chips.notSaved}</span>; })()}
    <CreationPreview childId={childId} creation={item.creation} />
    {(!canPlay || canPlay(CREATION_ACTIVITY[item.creation.kind])) && <button type="button" className="studio-v2__glass-button" onClick={() => { if (store.isCurrent()) onActivity(CREATION_ACTIVITY[item.creation.kind]); }}>{w.remix}</button>}
  </li>)}</>;
}
