import { moveAmongPlaces } from './studio3/workshopNav';
import React from "react";
import { studio3Copy } from "./studio3/studio3Copy";
import { BookOpen, DoorOpen, Paintbrush, Sticker } from "lucide-react";
import { StudioSky } from "./studioShell";
import { StudioWorldPlate } from "./StudioStage";
import "./studioBase.css";
import "./studioKeepsakes.css";
import "./studioCollection.css";
import { useKidTheme } from "../../../hooks/useKidTheme";
import { ageMonthsFromProfile } from "../../../lib/childAge";
import { kidArtSrcSet, storyCoverArt, storySceneArt } from "../../../lib/kidThemeManifest";
import { BookReturn, BookReturns } from "../BookReturn";
import { StoryProp } from "../StoryProp";
import { LibraryBookCover } from "../LibraryBookCover";
import { useChildLibraryBooks } from "../useChildLibraryBooks";
import { collectionTiles } from "./collectionBooks";
import { useArbor } from "../../../context/ArborContext";
import { useLanguage } from "../../../context/LanguageContext";
import { useKidSouvenirs } from "../rewards/useKidSouvenirs";
import { souvenirStrip, QUEST_SOUVENIR_REF } from "../rewards/kidSouvenirs";
import { KidSouvenirSticker } from "../rewards/KidSouvenir";
import { sneakFreezeFlagOn } from "../kidWorlds";
import { onKidPiecePointerDown } from "../kidPieceTap";
import { studioActivityFromLegacy, studioActivityFits, type StudioActivityId } from "./studioCatalog";
import { studioCopy } from "./studioCopy";
import { studioCollectionText, studioQuestText } from "./studioProgress";
import { StudioActivityArt } from "./StudioActivityArt";
import { StudioCreationTiles } from './StudioCreationResult';
import { useStudioCreations } from './studioCreations';
import { kidSessionCopy } from '../kidSessionCopy';

import { STUDIO3_CAST_CARDS, type Studio3RoomId } from "../../../lib/studio3Art";
import { roomAllowsActivity } from "./studio3/studioAccess";

/** A story always keeps its title, even when its picture cannot load. */
function StoryPicture({ id }: { id: string }) {
  const theme = useKidTheme();
  const art = storyCoverArt(theme, id) ?? storySceneArt(id);
  const [failed, setFailed] = React.useState<string>();
  if (!art || art.hasHero || failed === art.src480) return null;
  return <img alt="" src={art.src480} srcSet={kidArtSrcSet(art)} sizes="100px"
    draggable={false} loading="lazy" decoding="async" style={{ objectPosition: art.objectPosition }}
    onError={() => setFailed(art.src480)} />;
}

/** Use the same activity picture as the room. A maker is an invitation,
 * never a placeholder for something the child has not saved yet. */
function KeepsakesFirst({ lang, children }: { lang: "en" | "he"; children: React.ReactNode }) {
  const copy = studioCollectionText[lang];
  const icons = [DoorOpen, Paintbrush, Sticker];
  return <div className="studio-keepsakes__panel studio-keepsakes__first" data-studio-keepsakes-first="">
    <h2>{copy.firstTitle}</h2>
    <ol className="studio-keepsakes__steps">{copy.firstSteps.map((step, i) => { const Icon = icons[i]; return <li key={step}><span aria-hidden="true"><Icon size={20} /></span>{step}</li>; })}</ol>
    <div className="studio-keepsakes__starts">{children}</div>
  </div>;
}

// Mount only when the matching, available story actually renders. This
// waits for the private ledger without polling or looking up an imported id.
function RestoreStoryFocus() {
  const marker = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const tile = marker.current?.closest("button");
      tile?.focus({ preventScroll: true });
      tile?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return <span hidden ref={marker} />;
}

export interface StudioCollectionProps {
  returnStoryId?: string;
  onActivity: (id: StudioActivityId) => void;
  /** A book keepsake opens its own book (the overlay's library reader). */
  onOpenBook: (bookId: string) => void;
  /** Earlier stories open in the story reader, using the same shelf gates as My books. */
  onOpenStory?: (storyId: string) => void;
  onHome: () => void;
  onQuest?: () => void;
  rooms?: readonly Studio3RoomId[];
  onBooks?: () => void;
}

/** My creations (KS3-I A6, KS-09): the bar names the page (one name, studioCopy.collection), so the
 *  page draws no title card. A short picture strip (the plate) leads, then TWO shelves: "I made"
 *  (the child's creations, each with its save state, reopening in its maker) and "I found" (the
 *  souvenirs; a book keepsake is its cover and opens its book). Each shelf sits on its own panel
 *  with its own empty line; a child with neither sees only the designed first page. */
export function StudioCollection({ returnStoryId, onActivity, onOpenBook, onOpenStory, onQuest, onHome, rooms, onBooks }: StudioCollectionProps) {
  const { childProfile } = useArbor(); const { uiLang, aiLang } = useLanguage();
  const lang = uiLang === "he" ? "he" : "en";
  const ledger = useKidSouvenirs(childProfile.id); const copy = studioCollectionText[lang];
  const names = studioCopy(lang);
  const library = useChildLibraryBooks(childProfile.id, childProfile);
  const items = collectionTiles(souvenirStrip(ledger.items), library, lang, aiLang, ageMonthsFromProfile(childProfile));
  const creations = useStudioCreations(childProfile.id);
  const shelves = kidSessionCopy(lang).shelves;
  const canPlay = (id: StudioActivityId) => (!rooms || roomAllowsActivity(id, rooms, childProfile))
    && studioActivityFits(id, childProfile, lang, undefined, { sneakEnabled: sneakFreezeFlagOn() });
  const firstMaker = rooms && (["stitch-garden", "bottle-lab", "calm-builder", "rhythm-garden"] as const).find(canPlay);
  const madeEmpty = creations.loaded && !creations.items.length;
  const foundEmpty = ledger.loaded && !items.length;
  const allEmpty = madeEmpty && foundEmpty;
  const unavailable = studio3Copy(lang).unavailable;
  // Keep the two first steps available independently as each shelf fills.
  const make = firstMaker && <button type="button" className="studio-v2__glass-button studio-keepsakes__start"
    data-studio-keepsakes-make={firstMaker} onClick={() => { if (creations.isCurrent()) onActivity(firstMaker); }}>
    <StudioActivityArt id={firstMaker} crew={false} />
    <span>{names.activities[firstMaker].title}</span>
  </button>;
  const read = onBooks && <button type="button" className="studio-v2__glass-button studio-keepsakes__start"
    data-studio-keepsakes-make={allEmpty && !firstMaker ? "books" : undefined} data-studio-keepsakes-read=""
    onClick={() => { if (ledger.isCurrent()) onBooks(); }}>
    <span className="studio-keepsakes__story-choice" aria-hidden="true">
      <BookOpen size={26} />
      <img src={STUDIO3_CAST_CARDS.story.src480} alt="" draggable={false} decoding="async"
        style={{ objectPosition: STUDIO3_CAST_CARDS.story.position }} onError={event => { event.currentTarget.hidden = true; }} />
    </span>
    <span>{lang === "he" ? "לבחור סיפור" : "Pick a story"}</span>
  </button>;
  const made = <section className="studio-keepsakes__shelf" data-studio-shelf="made" data-empty={madeEmpty} aria-labelledby="studio-shelf-made">
    <h2 id="studio-shelf-made"><Paintbrush size={22} aria-hidden="true" />{shelves.made}</h2>
    {!creations.loaded ? <p role="status">{copy.loading}</p> : madeEmpty
      ? <><p className="studio-keepsakes__shelf-empty">{shelves.madeEmpty}</p>{make}</>
      : <ul className="studio-keepsakes__collection" onKeyDown={moveAmongPlaces}><StudioCreationTiles childId={childProfile.id} onActivity={onActivity} canPlay={canPlay} /></ul>}
  </section>;
  return <section className="studio-v2 studio-keepsakes studio-keepsakes--collection" data-studio-collection="" dir={lang === "he" ? "rtl" : "ltr"} onPointerDownCapture={onKidPiecePointerDown}>
    <StudioSky />
    {/* The bar shows the page's name; the heading keeps it for screen readers (same words). */}
    <h1 className="sr-only" data-studio-collection-title="">{names.collection}</h1>
    <div className="studio-keepsakes__strip" aria-hidden="true"><StudioWorldPlate worldId="stories" sizes="(max-width: 700px) calc(100vw - 32px), 1100px" priority /></div>
    {/* Put the child's work first, including in reading order. An empty shelf
        becomes a short hint below the full one. */}
    {!allEmpty && <>
      {!madeEmpty && made}
      <section className="studio-keepsakes__shelf" data-studio-shelf="found" data-empty={foundEmpty} aria-labelledby="studio-shelf-found">
        <h2 id="studio-shelf-found"><Sticker size={22} aria-hidden="true" />{shelves.found}</h2>
        {!ledger.loaded ? <p role="status">{copy.loading}</p> : foundEmpty
          ? <><p className="studio-keepsakes__shelf-empty">{read
            ? (lang === "he" ? "בסוף הסיפור מחכה כאן מזכרת." : "Finish a story to find its cover here.")
            : shelves.foundEmpty}</p>{read}</>
          : <BookReturns childId={childProfile.id}><ul className="studio-keepsakes__collection" onKeyDown={moveAmongPlaces}>
            {items.map(({ item, book }) => {
              const isQuest = item.kind === "world" && item.refId === QUEST_SOUVENIR_REF;
              const activity = item.kind === "world" ? studioActivityFromLegacy(item.refId) : undefined;
              const title = isQuest ? studioQuestText[lang].title : item.kind === "book" ? book?.title ?? copy.book
                : activity ? names.activities[activity.id].title : copy.unknown;
              const open = isQuest ? onQuest
                : book?.kind === "library" ? () => onOpenBook(book.id)
                : book?.kind === "story" && onOpenStory ? () => onOpenStory(book.id)
                : activity && canPlay(activity.id) ? () => onActivity(activity.id) : undefined;
              const content = <>
                {open && book?.kind === "story" && book.id === returnStoryId && <RestoreStoryFocus />}
                {item.kind === "book" ? <span className="studio-keepsakes__book" aria-hidden="true">
                  <BookOpen size={36} />
                  {book?.kind === "library" && <LibraryBookCover childId={childProfile.id} entry={book.entry} />}
                  {book?.kind === "story" && <><StoryPicture id={book.id} /><StoryProp id={book.id} /></>}
                </span> : <KidSouvenirSticker kind={item.kind} refId={item.refId} />}
                <span className="studio-keepsakes__name" dir="auto">
                  {book && open ? <>{title}<BookReturn id={book.id} lang={lang} entry={book.kind === "library" ? book.entry : undefined} /></> : title}
                </span>
              </>;
              return <li key={item.id}>{open
                ? <button type="button" className="studio-v2__glass-button studio-keepsakes__item" data-studio-keepsake={item.kind}
                  data-kid-library-book={book?.kind === "library" ? book.id : undefined}
                  data-kid-book={book?.kind === "story" ? book.id : undefined}
                  onClick={() => { if (ledger.isCurrent()) open(); }}>{content}</button>
                : <div className="studio-keepsakes__item" data-studio-unavailable="">
                  {content}<small>{unavailable}</small>
                </div>}
              </li>;
            })}
          </ul></BookReturns>}
      </section>
      {madeEmpty && made}
    </>}
    {allEmpty && <KeepsakesFirst lang={lang}>
      {make}{read}
      {!make && !read && <button type="button" className="studio-v2__glass-button studio-keepsakes__make"
        data-studio-keepsakes-make="home" onClick={() => { if (creations.isCurrent()) onHome(); }}>{copy.firstHome}</button>}
    </KeepsakesFirst>}
  </section>;
}
export default StudioCollection;
