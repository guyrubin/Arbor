/**
 * lib/library/bookPrint — H23 (Arbor 2.0, CAP-Gaps "story pictures, print";
 * Kids B-BOOK-23 / B-BOOK-59): "Print {name}'s book", the PARENT-ONLY printed
 * copy of a shelf book, rendered on the device and handed to the one print
 * shell (lib/reportExport.deliverPrintableHtml). Zero calls, zero generation.
 *
 *   · Behind the B-BOOK-23 consent line: the line is on screen before the tap,
 *     and every book needs its own explicit tap (components/stories/BookPrintCard);
 *   · pictures are the book's own reviewed CHILD-FREE plates only (platePolicy
 *     plateReviewed) — no photo, no hero sheet, no likeness of the child is
 *     printed; a page whose plate is not reviewed prints its words alone;
 *   · the words are the book's authored words in the parent's language, Hebrew
 *     in the child's grammatical gender, the name filled in;
 *   · Hebrew is a right-to-left document; a diagonal watermark names it a
 *     parent copy on every page.
 */
import { deliverPrintableHtml, slugForFile } from "../reportExport";
import { isolate } from "../i18n";
import { fmtDayV10 } from "../formatDate";
import { getPlate, LIBRARY_BOOKS, publishedBook } from "./books";
import { fillHero, heGender, labelFor, lineFor } from "./bookText";
import { plateReviewed } from "./platePolicy";
import type { Book, BookLang, BookReaderChild } from "./types";

/** H23: every name is bidi-isolated here, for the paragraph's own direction,
 *  so the print sheet and the Stories card both get it (display-time only). */
export const BOOK_PRINT_COPY = {
  en: {
    action: (title: string) => `Print ${title}`,
    confirm: (title: string) => `Yes, print ${title}`,
    cancel: "Not now",
    title: (name: string) => `${isolate(name)}'s book`,
    kicker: "Arbor · a parent copy",
    watermark: (name: string) => `Parent copy · ${isolate(name)}`,
    consent: (name: string) => `Family data: ${isolate(name)}'s book, printed by a parent from Arbor. The pictures are Arbor's own paintings with no child in them; no photo and no likeness of ${isolate(name)} is printed. Share it only with people you trust with ${isolate(name)}'s information. Each book is printed only with its own tap.`,
    printed: (date: string) => `Printed on ${date}.`,
    footer: "Arbor · printed on this device; nothing was uploaded.",
    heading: "Print a book",
  },
  he: {
    action: (title: string) => `להדפיס את ${title}`,
    confirm: (title: string) => `כן, להדפיס את ${title}`,
    cancel: "לא עכשיו",
    title: (name: string) => `הספר של ${isolate(name, "he")}`,
    kicker: "ארבור · עותק להורים",
    watermark: (name: string) => `עותק להורים · ${isolate(name, "he")}`,
    consent: (name: string) => `מידע משפחתי: הספר של ${isolate(name, "he")}, שהודפס על ידי הורה מארבור. התמונות הן ציורים של ארבור שאין בהם ילדים; לא מודפסים תמונה או דמות של ${isolate(name, "he")}. שתפו אותו רק עם אנשים שאתם סומכים עליהם עם המידע של ${isolate(name, "he")}. כל ספר מודפס רק בלחיצה משלו.`,
    printed: (date: string) => `הודפס ב-${date}.`,
    footer: "ארבור · הודפס במכשיר הזה; שום דבר לא הועלה.",
    heading: "הדפסת ספר",
  },
} as const;

export interface BookPrintInput {
  bookId: string;
  child: Pick<BookReaderChild, "name" | "gender">;
  lang: BookLang;
  now: Date;
  /** Absolute origin for the plate files in the printed document. */
  origin: string;
}

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** The shelf books that may be printed: real library books (never fixtures or plans). */
export function printableBooks(): Book[] {
  return Object.values(LIBRARY_BOOKS).filter(book => publishedBook(book.id) && !book.credits);
}

/** The whole printable document, or null for an unknown book. */
export function renderBookPrintHtml({ bookId, child, lang, now, origin }: BookPrintInput): string | null {
  const book = Object.prototype.hasOwnProperty.call(LIBRARY_BOOKS, bookId) ? LIBRARY_BOOKS[bookId] : undefined;
  if (!book || book.credits || !publishedBook(book.id)) return null;
  const c = BOOK_PRINT_COPY[lang];
  const first = child.name?.trim().split(/\s+/)[0] || (lang === "he" ? "הילד" : "your child");
  // The copy isolates the name for its own paragraph (EN: LTR, HE: RTL).
  const name = first;
  const gender = heGender(child.gender);
  const dir = lang === "he" ? "rtl" : "ltr";
  const title = labelFor(book.title, lang);
  const pages = [book.cover, ...book.pages].map((page) => {
    const plate = getPlate(book.id, page.plateId);
    const src = plate && plateReviewed(plate) ? `${origin}${plate.file}` : null;
    const words = fillHero(lineFor(page.text, lang, gender), first, lang);
    return `<figure class="page">${src ? `<img src="${esc(src)}" alt="" />` : ""}<figcaption dir="auto">${esc(words)}</figcaption></figure>`;
  });
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(c.title(name))} — ${esc(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Nunito', -apple-system, system-ui, sans-serif; color: #29333f; max-width: 760px; margin: 0 auto; padding: 24px; position: relative; }
    .kicker { font-size: 11px; letter-spacing: .08em; color: #69747f; margin: 0 0 6px; }
    h1 { font-size: 28px; margin: 0 0 4px; }
    .sub { color: #69747f; font-size: 13px; margin: 0 0 18px; }
    .page { margin: 0 0 18px; break-inside: avoid; page-break-inside: avoid; }
    .page img { display: block; width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: 12px; }
    .page figcaption { font-size: 16px; line-height: 1.55; margin-top: 8px; }
    .watermark { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: -1; }
    .watermark span { transform: rotate(-28deg); font-size: 34px; font-weight: 800; color: #29333f; opacity: .07; white-space: nowrap; }
    .consent { margin-top: 22px; padding: 12px 14px; border: 1px solid #e8edea; border-radius: 10px; font-size: 12px; }
    .footer { margin-top: 12px; color: #69747f; font-size: 11px; }
    @media print { body { padding: 0; max-width: none; } }
  </style></head><body>
  <div class="watermark" aria-hidden="true"><span>${esc(c.watermark(name))}</span></div>
  <p class="kicker">${esc(c.kicker)}</p>
  <h1 dir="auto">${esc(title)}</h1>
  <p class="sub" dir="auto">${esc(c.title(name))} · ${esc(c.printed(fmtDayV10(now, lang, now)))}</p>
  ${pages.join("\n  ")}
  <p class="consent" dir="auto">${esc(c.consent(name))}</p>
  <p class="footer">${esc(c.footer)}</p>
  <script>window.onload=function(){setTimeout(function(){window.print();},250);}</script>
  </body></html>`;
}

/** The parent's confirmed tap (one per book): render on the device, hand to the print shell. */
export async function openPrintableBook(input: BookPrintInput): Promise<void> {
  const html = renderBookPrintHtml(input);
  if (!html) return;
  const book = LIBRARY_BOOKS[input.bookId];
  const title = labelFor(book.title, input.lang);
  await deliverPrintableHtml(html, `${slugForFile(book.id)}-${slugForFile(input.child.name ?? "")}.html`, title);
}
