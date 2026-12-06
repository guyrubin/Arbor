import "./lanternGlyph.css";

/** The lantern: drawn in code (no new art file), like the racer's own chapter marks. Unlit on
 *  the shelf and on the way; lit once Rover has carried it to the workshop. */
export function LanternGlyph({ lit = false, className }: { lit?: boolean; className?: string }) {
  return <svg viewBox="0 0 48 72" className={className} data-lit={lit ? "" : undefined} aria-hidden="true" focusable="false">
    {lit && <circle cx="24" cy="44" r="22" className="lantern-glyph__halo" />}
    <path d="M17 13a7 7 0 0 1 14 0" fill="none" className="lantern-glyph__metal" strokeWidth="3" strokeLinecap="round" />
    <path d="M12 20h24l-3-6H15z" className="lantern-glyph__cap" />
    <rect x="13" y="20" width="22" height="38" rx="5" className="lantern-glyph__glass" />
    <path d="M18 22v34M30 22v34" className="lantern-glyph__metal" strokeWidth="2" />
    <path d="M24 31c4 5 5 9 5 12a5 5 0 0 1-10 0c0-3 1-7 5-12z" className="lantern-glyph__flame" />
    <path d="M10 58h28v5a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3z" className="lantern-glyph__cap" />
  </svg>;
}
