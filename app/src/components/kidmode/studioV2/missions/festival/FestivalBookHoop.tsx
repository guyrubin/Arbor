import { FESTIVAL_PATTERN, festivalMotifFor, festivalOfManyFlowers, type FestivalMotif } from "../../../../../lib/library/books/festivalOfManyFlowers";

/** A transient stage prop. The book's public felt pieces stay separate from a child's saved textile. */
export function bookMotifName(motif: FestivalMotif, lang: "en" | "he"): string {
  return festivalOfManyFlowers.decision.choices.find((c) => festivalMotifFor(c.id) === motif)!.label[lang];
}

// Project the very same arrangement as the page onto the inside edge of the wooden hoop.
const radius = 43;
export function FestivalBookHoop({ motif }: { motif: FestivalMotif }) {
  return <span className="fest-book-hoop" data-festival-motif={motif} aria-hidden="true" dir="ltr">
    {FESTIVAL_PATTERN[motif].map(({ id, art, x, y, height }) =>
      <img key={id} data-festival-piece={id} src={art.file} alt="" draggable={false}
        style={{ left: `${50 + x * radius}%`, top: `${50 + y * radius}%`, height: `${height * radius}%` }} />
    )}
  </span>;
}

/** Make a temporary change before hanging the banner, with no save or overwrite. */
export function FestivalBookChoices({ motif, lang, choose }: { motif: FestivalMotif; lang: "en" | "he"; choose: (next: FestivalMotif) => void }) {
  return <div className="fest-book-picks" role="group" aria-label={festivalOfManyFlowers.title[lang]}>
    {festivalOfManyFlowers.decision.choices.map(({ id, label }) => {
      const design = festivalMotifFor(id);
      return design && <button type="button" className="fest-book-pick" key={id} onClick={() => choose(design)}
        aria-pressed={motif === design} aria-label={label[lang]} data-festival-pick={design}>
        <FestivalBookHoop motif={design} />
      </button>;
    })}
  </div>;
}
