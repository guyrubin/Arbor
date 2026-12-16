/** Kids Studio 3.0 review (flag studio3): the real Studio3Home, rooms, Chaos Garage and the
 *  existing games they open, on the synthetic preview adapters. Open with ?studio3Review
 *  (&lang=he for Hebrew). No telemetry, no real profile, no cloud writes. */
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, Languages } from 'lucide-react';
import { PreviewProvider, configurePreviewChild, useLanguage } from './adapters';
import Studio3Home from '../../src/components/kidmode/studioV2/studio3/Studio3Home';
import Studio3Room from '../../src/components/kidmode/studioV2/studio3/Studio3Room';
import ChaosGarage from '../../src/components/kidmode/studioV2/studio3/ChaosGarage';
import StudioWorld from '../../src/components/kidmode/studioV2/StudioWorld';
import StudioGame from '../../src/components/kidmode/studioV2/StudioGame';
import StudioCollection from '../../src/components/kidmode/studioV2/StudioCollection';
import { studio3Copy } from '../../src/components/kidmode/studioV2/studio3/studio3Copy';
import { STUDIO3_ROOM_ORDER, studio3RoomForActivity } from '../../src/components/kidmode/studioV2/studio3/studio3Rooms';
import { studioCopy } from '../../src/components/kidmode/studioV2/studioCopy';
import { studioSurfaceFor, type StudioActivityId, type StudioWorldId } from '../../src/components/kidmode/studioV2/studioCatalog';
import type { Studio3RoomId } from '../../src/lib/studio3Art';
import { setKidAudioChild, closeKidAudio } from '../../src/components/kidmode/audio/kidAudio';
import { HoldExitButton } from '../../src/components/kidmode/HoldExitButton';
import { KidSoundToggle } from '../../src/components/kidmode/kidReadAloud';
import './styles.css';
import '../../src/components/kidmode/studioV2/studioBar.css';
import './preview.css';

const childId = 'studio-v2-synthetic-review';
type V = { v: 'home' } | { v: 'room'; room: Studio3RoomId } | { v: 'garage'; secret?: boolean } | { v: 'game'; id: StudioActivityId } | { v: 'world'; id: StudioWorldId } | { v: 'collection' };

function Review() {
  const { uiLang, setUiLang } = useLanguage();
  const start = new URLSearchParams(location.search);
  const [view, setView] = useState<V>(() => {
    const room = start.get('room') as Studio3RoomId | null;
    if (start.has('garage')) return { v: 'garage' };
    return room ? { v: 'room', room } : { v: 'home' };
  });
  useEffect(() => { setKidAudioChild(childId); return () => closeKidAudio(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [view]);
  const s3 = studio3Copy(uiLang), s2 = studioCopy(uiLang);
  const home = () => setView({ v: 'home' });
  const openGame = (id: StudioActivityId) => setView(studioSurfaceFor(id) === 'studio-game' ? { v: 'game', id } : { v: 'home' });
  const title = view.v === 'room' ? s3.rooms[view.room].title : view.v === 'garage' ? s3.garage.title : view.v === 'game' ? s2.activities[view.id].title : view.v === 'world' ? s2.worlds[view.id].title : s2.collection;
  const back = () => {
    if (view.v === 'game') { const room = studio3RoomForActivity(view.id); setView(room ? { v: 'room', room } : { v: 'home' }); }
    else if (view.v === 'garage') setView({ v: 'room', room: 'toybox' });
    else home();
  };
  return <>
    <main className="arbor-play studio-review" data-kid-studio="" data-studio3-review={view.v} dir={uiLang === 'he' ? 'rtl' : 'ltr'}>
      {view.v !== 'home' && <header className="studio-v2-bar review-bar"><button onClick={back} aria-label={uiLang === 'he' ? 'חזרה' : 'Back'}><ArrowLeft /></button><strong data-kid-bar-title="">{title}</strong><KidSoundToggle childId={childId} lang={uiLang} /><HoldExitButton onExit={home} /></header>}
      {view.v === 'home' && <Studio3Home onRoom={room => setView({ v: 'room', room })} onGarage={() => setView({ v: 'garage' })} onActivity={openGame} onWorld={id => setView({ v: 'world', id })} onCollection={() => setView({ v: 'collection' })} onBooks={() => setView({ v: 'world', id: 'stories' })} onExit={home} onQuest={home} />}
      {view.v === 'room' && <Studio3Room key={view.room} room={view.room} onActivity={openGame} onGarage={o => setView({ v: 'garage', secret: o?.secret })} onBooks={() => setView({ v: 'world', id: 'stories' })} />}
      {view.v === 'garage' && <ChaosGarage secret={view.secret} onBack={() => setView({ v: 'room', room: 'toybox' })} />}
      {view.v === 'game' && <StudioGame activityId={view.id} onBack={back} />}
      {view.v === 'world' && <StudioWorld worldId={view.id} onActivity={openGame} onBooks={home} />}
      {view.v === 'collection' && <StudioCollection onActivity={openGame} onOpenBook={home} onQuest={home} onHome={home} rooms={STUDIO3_ROOM_ORDER} />}
    </main>
    <footer className="review-tools" data-kid-studio=""><span>{uiLang === 'he' ? 'סטודיו 3.0 • תצוגת עיצוב עם ילד סינתטי' : 'Kids Studio 3.0 • design review with a synthetic child'}</span><button onClick={() => setUiLang(uiLang === 'he' ? 'en' : 'he')}><Languages size={18} />{uiLang === 'he' ? 'English' : 'עברית'}</button></footer>
  </>;
}

export function mountStudio3Review(root: HTMLElement) {
  configurePreviewChild({ id: childId, name: 'Noa', age: 6, ageMonths: 74, ageMonthsAsOf: '2026-11-19', kidTheme: 'film3d' });
  createRoot(root).render(<PreviewProvider><Review /></PreviewProvider>);
}
