/**
 * H23 (Arbor 2.0; Kids B-BOOK-23 / B-BOOK-59) — "Print {name}'s book" on the
 * parent's Stories screen. The B-BOOK-23 consent line is on screen before any
 * print, and every book needs its own explicit tap: "Print {title}" opens the
 * confirmation for THAT book only ("Yes, print {title}"), and nothing prints
 * until it is pressed. Parent register only (never mounted in Kid Mode); the
 * print is child-free plates and words (lib/library/bookPrint).
 */
import React, { useState } from "react";
import { Printer } from "lucide-react";
import { bandFor, fits } from "../../lib/age/forChild";
import { BOOK_PRINT_COPY, openPrintableBook, printableBooks } from "../../lib/library/bookPrint";
import { labelFor } from "../../lib/library/bookText";
import type { ChildProfile } from "../../types";

export function BookPrintCard({ child, lang, onPrint = openPrintableBook }: {
  child: Pick<ChildProfile, "name" | "gender"> & Partial<ChildProfile>;
  lang: "en" | "he";
  onPrint?: typeof openPrintableBook;
}) {
  const c = BOOK_PRINT_COPY[lang];
  const first = child.name?.trim().split(/\s+/)[0] || (lang === "he" ? "הילד" : "your child");
  const band = bandFor(child as ChildProfile);
  const books = printableBooks().filter((b) => fits(b.ageBands, band));
  const [asking, setAsking] = useState<string | null>(null);
  if (!books.length) return null;
  return (
    <section data-testid="stories-print" data-module="stories-print" className="rounded-[18px] p-4 space-y-3" dir={lang === "he" ? "rtl" : "ltr"} style={{ background: "var(--arbor-paper-elevated)", boxShadow: "inset 0 0 0 1px var(--arbor-rule)" }}>
      <h3 className="m-0 t-sm font-extrabold" style={{ color: "var(--arbor-ink)" }}>{c.heading}</h3>
      {/* B-BOOK-23: the consent line, before any print tap. */}
      <p data-testid="stories-print-consent" className="m-0 text-[12.5px] leading-snug" dir="auto" style={{ color: "var(--arbor-ink-soft)" }}>{c.consent(first)}</p>
      <ul className="m-0 p-0 list-none space-y-2">
        {books.map((book) => {
          const title = labelFor(book.title, lang);
          const open = asking === book.id;
          return (
            <li key={book.id} data-print-book={book.id} className="flex flex-wrap items-center gap-2">
              {!open ? (
                <button type="button" data-print-ask={book.id} onClick={() => setAsking(book.id)} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-full t-sm font-bold" style={{ color: "var(--arbor-ink)", boxShadow: "inset 0 0 0 1.5px var(--arbor-rule-strong)" }}>
                  <Printer size={18} aria-hidden="true" /><bdi>{c.action(title)}</bdi>
                </button>
              ) : (
                <>
                  <button type="button" data-print-confirm={book.id} onClick={() => { setAsking(null); void onPrint({ bookId: book.id, child, lang, now: new Date(), origin: typeof window !== "undefined" ? window.location.origin : "" }); }} className="inline-flex items-center gap-2 min-h-11 px-4 rounded-full t-sm font-bold" style={{ background: "var(--arbor-ink)", color: "var(--arbor-on-accent)" }}>
                    <Printer size={18} aria-hidden="true" /><bdi>{c.confirm(title)}</bdi>
                  </button>
                  <button type="button" onClick={() => setAsking(null)} className="min-h-11 px-3 t-sm font-bold" style={{ color: "var(--arbor-muted)" }}>{c.cancel}</button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default BookPrintCard;
