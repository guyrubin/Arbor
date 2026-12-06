import React, { useMemo, useState } from "react";
import { useArbor } from "../../context/ArborContext";
import { useLanguage } from "../../context/LanguageContext";
import { domainShortName } from "../../lib/domains/registry";
import { domainHue } from "../../lib/domains/visuals";
import type { Observation } from "../../lib/observations";
import { resolveHebrewSlash } from "../../lib/hebrewSlashGender";
import { readReading, writeReading, type ReadingAnswer } from "../companion/portrait/readingStore";
import { noticedReadings, type NoticedReading } from "./noticed";
import { journalCopy } from "./journalCopy";
import "./journal.css";

/**
 * AB-Child-D rail — "Arbor noticed": up to two readings about when and where
 * kept moments happened (noticed.ts), each with its area dots and how many
 * moments it rests on, "Keep as a note" / "Not useful" (the parent's answer,
 * on this device: companion/portrait/readingStore, swept by the child's
 * erase), and the footer that says what these readings are never about.
 */
export default function ArborNoticed({ observations, now, name }: { observations: readonly Observation[]; now: Date; name: string }) {
  const { childProfile } = useArbor();
  const { t, uiLang } = useLanguage();
  const c = journalCopy(uiLang);
  const gender = childProfile.gender ?? null;
  const readings = useMemo(() => noticedReadings(observations, now), [observations, now]);
  const [answers, setAnswers] = useState<Record<string, ReadingAnswer | null>>({});
  const answerOf = (r: NoticedReading) => (r.id in answers ? answers[r.id] : readReading(childProfile.id, r.id));
  const answer = (r: NoticedReading, a: ReadingAnswer | null) => {
    writeReading(childProfile.id, r.id, a);
    setAnswers((prev) => ({ ...prev, [r.id]: a }));
  };
  const line = (r: NoticedReading) => {
    const area = domainShortName(r.domain, t);
    const n = r.moments.length;
    switch (r.kind) {
      case "place": return c.placeReading(area, c.list(r.places.map((p) => c.placesInline[p])));
      case "weekend": return c.weekendReading(n, area);
      case "evening": return c.eveningReading(n, area);
      case "morning": return c.morningReading(n, area);
    }
  };
  // A reading the parent called not useful stays gone (until its moments change).
  const shown = readings.filter((r) => answerOf(r) !== "not" || answers[r.id] === "not");

  return (
    <section className="jn" aria-labelledby="jn-h" data-testid="arbor-noticed">
      <h2 className="jhd" id="jn-h"><i aria-hidden="true" />{c.noticed}</h2>
      {shown.length === 0 && <p className="jn-none" data-testid="noticed-none">{c.noticedNone}</p>}
      {shown.map((r) => {
        const a = answerOf(r);
        const dotted = r.moments.slice(0, 6);
        return (
          <div key={r.id} className="jn-item" data-testid="noticed-reading" data-kind={r.kind}>
            <p className="jn-t" dir="auto">{line(r)}</p>
            <div className="jn-src">
              {dotted.map((o) => <i key={o.id} aria-hidden="true" style={{ background: domainHue(r.domain) }} />)}
              <span>{c.momentsN(r.moments.length)}</span>
            </div>
            {a ? (
              <div className="jn-row">
                <span className="wq-done" role="status">{a === "right" ? c.keptNote : c.dropped}</span>
                <button type="button" className="jbtn ghost" onClick={() => answer(r, null)} data-testid="noticed-undo">{c.undo}</button>
              </div>
            ) : (
              <div className="jn-row">
                <button type="button" className="jbtn lav" onClick={() => answer(r, "right")} data-testid="noticed-keep">{c.keepNote}</button>
                <button type="button" className="jbtn ghost" onClick={() => answer(r, "not")} data-testid="noticed-not">{c.notUseful}</button>
              </div>
            )}
          </div>
        );
      })}
      <p className="jn-foot">{resolveHebrewSlash(c.noticedFoot(name), gender)}</p>
    </section>
  );
}
