/** Shared conventions for the two Book Dash read-aloud adaptations.
 * See bookDashSources.md for the source and crop of each illustration. */
import { makePlate, type BookPlate, type PlateTable } from "../bookPlates";
import type { Book, BookLabel, BookLine, Page, PageOverlay } from "../types";

export const label = (en: string, he: string): BookLabel => ({ en, he });
/** The reader is never a character. The shared Hebrew script avoids gendered address. */
export const line = (en: string, he: string): BookLine => ({ en, he: { m: he, f: he } });

export function scene(id: string, plateId: string, text: BookLine, description: BookLabel,
  extra: Partial<Pick<Page, "overlays" | "artStates" | "echo" | "closing" | "repair">> = {}): Page {
  return { id, plateId, text, description, hero: null, ...extra };
}

type PlateNotes = Partial<Pick<BookPlate, "light" | "focus" | "window">>;
export function illustrations(bookId: string, width: number, entries: Record<string, PlateNotes>): PlateTable {
  return Object.fromEntries(Object.entries(entries).map(([id, { light = "day", ...notes }]) => [
    id, makePlate(bookId, id, light, {
      width, height: width * 2 / 3, textZone: "bottom", ...notes,
      provenance: {
        childFree: true, textFree: true,
        reviewedBy: "Codex visual inspection, 2026-12-13. Book Dash original art, CC BY 4.0.",
      },
    }),
  ]));
}

/** The stock cast is a static layer from the published illustration, never a child's sheet.
 * Object movement and changes of illustration are authored separately for each scene. */
export function layerFor(book: string) {
  return function layer(id: string, x: number, y: number, scale: number, aspect: number,
    extra: Pick<PageOverlay, "motion" | "showWhen" | "forChoices"> = {}): PageOverlay {
    return {
      id, file: `/visuals/books/${book}/overlays/${id}.webp`,
      x, y, scale, aspect, anchor: "center", shadow: 0, ...extra,
    };
  };
}

export function credits(source: string, original: BookLabel): NonNullable<Book["credits"]> {
  const sources = `Book Dash · CC BY 4.0\n${source}\nhttps://creativecommons.org/licenses/by/4.0/`;
  return {
    logo: "/visuals/book-dash.svg",
    label: label("Book Dash · CC BY 4.0", "Book Dash · CC BY 4.0"),
    details: label(
      `${original.en}\n\n${sources}\n\nArbor Kids Studio adapted the English, translated it into Hebrew, reframed and layered the art, and added interactive scenes and sound.`,
      `${original.he}\n\n${sources}\n\nסטודיו ארבור לילדים עיבד את הסיפור באנגלית, תרגם אותו לעברית, חתך וסידר את האיורים בשכבות והוסיף פעילויות וצלילים.`,
    ),
  };
}
