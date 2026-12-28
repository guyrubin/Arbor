import React from "react";
import { plansCopy } from "./plansCopy";

/**
 * Where a Challenge plan is on its way: Recognise, Agree, Preview, Try, Reflect, in reading
 * order (the row mirrors by itself in Hebrew). Stops behind are filled, the current one is
 * butter. The words carry it; the marks are decoration. Never a share or a score.
 */
export function JourneyBar({ current, lang, long = false, subs }: { current: 0 | 1 | 2 | 3 | 4; lang: "en" | "he"; long?: boolean; subs?: readonly string[] }) {
  const c = plansCopy(lang);
  const n = long ? c.stops : c.stopsShort;
  const names = [n.recognise, n.agree, n.preview, n.try, n.reflect];
  return (
    <div className="pb-way" role="img" aria-label={`${c.journey}: ${names.join(", ")}. ${names[current]}.`}>
      {names.map((name, i) => (
        <span key={i} className={i === current ? "n" : i < current ? "d" : undefined} aria-hidden="true">
          <i />
          {name}
          {subs?.[i] && <small>{subs[i]}</small>}
        </span>
      ))}
    </div>
  );
}
