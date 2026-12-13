import { studioBopArt } from "../../../../../lib/kidThemeManifest";
import { festivalMotifFor, festivalOfManyFlowers, type FestivalMotif } from "../../../../../lib/library/books/festivalOfManyFlowers";

/** A transient stage prop. The book's public felt pieces stay separate from a child's saved textile. */
export function bookMotifName(motif: FestivalMotif, lang: "en" | "he"): string {
  return festivalOfManyFlowers.decision.choices.find((c) => festivalMotifFor(c.id) === motif)!.label[lang];
}

const pieces = {
  flowers: ["bloom-open", "bloom-open", "bloom-open"],
  rings: ["rug"],
  both: ["bloom-open", "rug", "bloom-open"],
};

export function FestivalBookHoop({ motif }: { motif: FestivalMotif }) {
  return <span className="fest-book-hoop" data-festival-motif={motif} aria-hidden="true" dir="ltr">
    {pieces[motif].map((part, i) => <img key={i} src={studioBopArt(`rover-${part}`)} alt="" draggable={false} />)}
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
