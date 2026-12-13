/**
 * BookParts — B-BOOK-12 (fix round 1): the reader's small pieces.
 * - BookSoundToggle (ruling 7): a 48 px round PAPER toy, visible on the dark
 *   stage, speaker glyph with an on / off state. It is the same per-child kid
 *   mute (audio/kidAudio) every kid surface uses.
 * - PointingHand: the repair hint's glyph (inline SVG — the shipped icon
 *   subset has no hand), so the hint reads as an instruction, not a button.
 * - BookEnd (ruling 6): the end screen on paper — "The End" in the book face,
 *   the frame line, Read again + close, and under a quiet divider the parent
 *   panel collapsed behind "For the grown-up" (parent type scale).
 */
import { Fragment, useEffect, useRef, useState } from "react";
import { KidToy } from "../kidmode/KidToy";
import { setKidReadAloudMuted, useKidReadAloudMuted } from "../kidmode/audio/kidAudio";
import { bookString, type BookStringKey } from "../../lib/library/bookStrings";
import { heroParts, labelFor, lineFor } from "../../lib/library/bookText";
import { type AnyBook, type BookLabel, type BookLang, type HeGender, type PlanParentPanel } from "../../lib/library/types";

/** `muted` / `onToggle` let a read keep its own sound state (B-BOOK-46:
 *  reading together starts silent without changing the child's own setting). */
export function BookSoundToggle({ childId, lang, muted: mutedOverride, onToggle }: { childId: string; lang: BookLang; muted?: boolean; onToggle?: () => void }) {
  const childMuted = useKidReadAloudMuted(childId);
  const muted = mutedOverride ?? childMuted;
  return (
    <KidToy
      tone="paper"
      shape="round"
      size="s"
      data-book-sound=""
      data-muted={muted ? "" : undefined}
      aria-pressed={!muted}
      aria-label={bookString(muted ? "sound.off" : "sound.on", lang)}
      onClick={() => (onToggle ? onToggle() : setKidReadAloudMuted(childId, !muted))}
    >
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false" style={{ display: "block" }}>
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
        {muted ? (
          <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        )}
      </svg>
    </KidToy>
  );
}

/** Credits stay on the cover, outside the illustration and its crop. The
 *  source and licence URLs are readable here without leaving Kids Studio. */
export function BookCredits({ credits, lang }: { credits: NonNullable<AnyBook["credits"]>; lang: BookLang }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const title = bookString("credits", lang);
  const label = labelFor(credits.label, lang);
  const details = labelFor(credits.details, lang);
  useEffect(() => {
    // The Studio shell listens in document capture. Let Escape return to
    // the cover before the shell handles a request to leave the reader.
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !dialog.current?.open) return;
      event.preventDefault();
      event.stopPropagation();
      dialog.current.close();
    };
    window.addEventListener("keydown", dismiss, true);
    return () => window.removeEventListener("keydown", dismiss, true);
  }, []);
  return (
    <>
      <button type="button" className="bk-credits" data-book-credits="" aria-haspopup="dialog"
        aria-label={`${title} — ${label}`} onClick={() => {
          dialog.current?.showModal();
          heading.current?.focus();
        }}>
        <img src={credits.logo} alt="" draggable={false} />
        <span>{label}</span>
      </button>
      <dialog ref={dialog} className="bk-credit-sheet" data-book-credits-dialog="" aria-label={title}>
        <div className="bk-credit-copy" tabIndex={0} role="region" aria-label={title}>
          <h2 ref={heading} tabIndex={-1}>{title}</h2>
          {!details.includes(label) && <strong>{label}</strong>}
          <p>{details.split(/(https:\/\/\S+)/g).map((part, i) => part.startsWith("https://")
            ? <bdi dir="ltr" key={i}>{part}</bdi> : part)}</p>
        </div>
        <KidToy tone="go" size="s" glyph="close" onClick={() => dialog.current?.close()}>
          {bookString("credits.close", lang)}
        </KidToy>
      </dialog>
    </>
  );
}

export function BookReplay({ lang, onReplay, onReplayPhrase, failed }: {
  lang: BookLang;
  onReplay: () => void;
  onReplayPhrase?: () => void;
  failed: boolean;
}) {
  const label = bookString(failed ? "sound.unavailable" : "sound.replay", lang);
  const phraseLabel = bookString("sound.phrase", lang);
  return (
    <>
      <KidToy tone="paper" shape={failed ? "bar" : "round"} size="s" glyph="replay" data-book-replay=""
        data-audio-retry={failed ? "" : undefined} aria-label={label} title={label} onClick={onReplay}>
        {failed && <span role="status">{bookString("sound.retry", lang)}</span>}
      </KidToy>
      {!failed && onReplayPhrase && (
        <KidToy tone="paper" shape="round" size="s" data-book-replay-phrase=""
          aria-label={phraseLabel} title={phraseLabel} onClick={onReplayPhrase}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" style={{ display: "block" }}>
            <path d="M6 3h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-8l-5 3v-3a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3Z"
              stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M6 10.5 11.5 7v7L6 10.5Zm5.5 0L17 7v7l-5.5-3.5Z" fill="currentColor" />
          </svg>
        </KidToy>
      )}
    </>
  );
}

export function PointingHand() {
  return (
    <svg className="bk-hand" viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" focusable="false">
      <path
        d="M9 3.5a1.5 1.5 0 0 1 3 0V11l.6-.2a1.5 1.5 0 0 1 1.9 1.1l.1.3.4-.1a1.5 1.5 0 0 1 1.8 1.1l.1.3.3-.1a1.5 1.5 0 0 1 1.8 1.4V17a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 7.3 20l-2.6-4.3a1.4 1.4 0 0 1 2.2-1.7L9 16V3.5z"
        fill="currentColor"
      />
    </svg>
  );
}

function Named({ text, name }: { text: string; name: string }) {
  return (
    <>
      {heroParts(text, name).map((p, i) => (p.hero ? <bdi key={i} data-book-name="">{p.text}</bdi> : <Fragment key={i}>{p.text}</Fragment>))}
    </>
  );
}

/** The parent panel's sections in reading order, with their heading keys:
 *  the v2 panel (knows, whyNow, tomorrow, together) and the v1 one (builds,
 *  why) share one list; a book shows the sections it has. */
export function parentSections(pp: AnyBook["parent"], lang: BookLang, gender: HeGender): [BookStringKey, string][] {
  const out: [BookStringKey, string][] = [];
  const label = (key: BookStringKey, l: BookLabel | undefined) => l && out.push([key, labelFor(l, lang)]);
  // B-BOOK-75: a plan's panel adds the steps as the parent will do them, the
  // red lines (parent words, the door to care — never a score), the sources
  // and the first week; each list item is its own line under one heading.
  const list = (key: BookStringKey, items: BookLabel[] | undefined) => items?.forEach((l) => out.push([key, labelFor(l, lang)]));
  const plan = isPlan(pp) ? pp : null;
  label("grownUp.knows", pp.knows);
  label("grownUp.builds", pp.builds);
  label("grownUp.whyNow", pp.whyNow);
  label("grownUp.why", pp.why);
  list("grownUp.planSteps", plan?.planSteps);
  label("grownUp.firstWeek", plan?.firstWeek);
  label("grownUp.tomorrow", pp.tomorrow);
  out.push(["grownUp.ask", lineFor(pp.askAfter, lang, gender)]);
  if (pp.askAfterOptional) out.push(["grownUp.askMore", lineFor(pp.askAfterOptional, lang, gender)]);
  label("grownUp.together", pp.together);
  list("grownUp.watchFor", plan?.watchFor);
  list("grownUp.sources", plan?.sources);
  label("grownUp.source", pp.sourceNote);
  return out;
}

const isPlan = (pp: AnyBook["parent"]): pp is PlanParentPanel => Array.isArray((pp as PlanParentPanel).planSteps);

export function BookEnd({
  book,
  lang,
  gender,
  name,
  titlePx,
  typePx,
  onReadAgain,
  onClose,
  initialGrownUp = false,
  goodnight = false,
  compact = false,
  shortPage = false,
  playMoment,
}: {
  book: AnyBook;
  lang: BookLang;
  gender: HeGender;
  name: string;
  titlePx?: number;
  typePx?: number;
  onReadAgain: () => void;
  onClose: () => void;
  /** Test seam: the grown-up panel starts open. */
  initialGrownUp?: boolean;
  /** B-BOOK-45: the bedtime ending — "Goodnight", and the only control closes
   *  the book (no Read again, nothing that opens another book). */
  goodnight?: boolean;
  /** Compact paper pages keep all closing actions at 56px or larger. */
  compact?: boolean;
  /** Short phones keep the two reading actions side by side. */
  shortPage?: boolean;
  /** KS-05 joins (A2-09, kid mode only): "Play this moment" takes the book onto Story Stage
   *  (Read → Play → Make → Return). Never at bedtime: the goodnight ending only closes. */
  playMoment?: { label: string; onPlay: () => void };
}) {
  const [open, setOpen] = useState(initialGrownUp);
  const last = book.pages[book.pages.length - 1];
  const pp = book.parent;
  const toggle = (
    <button type="button" className="bk-grownup-toggle" data-book-grownup="" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
      {bookString("grownUp", lang)}
      <span aria-hidden="true" className="bk-grownup-caret" data-open={open ? "" : undefined} />
    </button>
  );
  if (open) {
    // the parent panel takes over the paper page (it scrolls inside)
    return (
      <section className="bk-end" data-book-end-screen="" data-grownup="" data-compact={compact ? "" : undefined}>
        {toggle}
        <dl className="bk-grownup" data-book-grownup-panel="">
          {parentSections(pp, lang, gender).map(([key, text], i, all) => (
            <Fragment key={`${key}:${i}`}>
              {(i === 0 || all[i - 1][0] !== key) && <dt data-grownup-section={key}>{bookString(key, lang)}</dt>}
              <dd>
                <Named text={text} name={name} />
              </dd>
            </Fragment>
          ))}
        </dl>
      </section>
    );
  }
  const short = shortPage && !goodnight;
  const close = (
    <KidToy tone="paper" size="l" glyph={short ? undefined : "close"} data-book-end-close="" onClick={onClose}>
      {bookString("close", lang)}
    </KidToy>
  );
  return (
    <section className="bk-end" data-book-end-screen="" data-goodnight={goodnight ? "" : undefined} data-compact={compact ? "" : undefined} data-short-page={short ? "" : undefined}>
      <div className="bk-end-main">
        <h1 className="bk-end-title" style={titlePx ? { fontSize: `${titlePx}px` } : undefined}>
          {bookString(goodnight ? "goodnight" : "theEnd", lang)}
        </h1>
        {last?.closing && (
          <p className="bk-end-frame" data-book-frame="" style={typePx ? { fontSize: `${typePx}px` } : undefined}>
            <Named text={lineFor(last.closing, lang, gender)} name={name} />
          </p>
        )}
      </div>
      <div className="bk-end-toys">
        {!goodnight && (
          <KidToy tone="go" size="l" glyph={short ? undefined : "replay"} data-book-read-again="" onClick={onReadAgain}>
            {bookString("readAgain", lang)}
          </KidToy>
        )}
        {short && close}
        {!goodnight && playMoment && (
          <KidToy tone="sapphire" size="l" glyph={short ? undefined : "celebration"} data-book-play-moment="" onClick={playMoment.onPlay}>
            {playMoment.label}
          </KidToy>
        )}
        {!short && close}
      </div>
      {toggle}
    </section>
  );
}
