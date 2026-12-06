import React from "react";

/**
 * AB-Foundations §6 "Line icons, one stroke" (A-System §1–§3) — the Arbor line set for the
 * places and the two entries below them. A 24 grid, one 1.9 stroke, round caps and joins,
 * no fill: a sunrise for Now, a home with two of its people for Family, growth rings for My
 * child, two leaves on one stem for Together, a leaf for For you, a held leaf for Care and a
 * shield for Safety. The paths are the board's own (A-System.dc.html).
 *
 * The rail, the phone's five tabs and the Care / Safety entries (the rail and the avatar
 * menu) draw these; no other glyph set names a place. A leaf, a ring and the mark never
 * mirror in Hebrew (DS-Spec §4), so nothing here flips with `dir`.
 *
 * Decorative by default: the button that holds it carries the name.
 */
export const PLACE_GLYPH_IDS = ["now", "family", "child", "together", "foryou", "care", "safety"] as const;
export type PlaceGlyph = (typeof PLACE_GLYPH_IDS)[number];

/** The stroke every line icon is drawn with (AB-Foundations §6). */
export const PLACE_ICON_STROKE = 1.9;

type Shape = { d?: string; circle?: { cx: number; cy: number; r: number; opacity?: number } };

export const PLACE_GLYPH_PATHS: Readonly<Record<PlaceGlyph, readonly Shape[]>> = Object.freeze({
  // Now: the sun rising over the horizon.
  now: [
    { d: "M3 18h18" },
    { d: "M6.5 18a5.5 5.5 0 0 1 11 0" },
    { d: "M12 7v2.5" },
    { d: "M5 10.5l1.6 1.4" },
    { d: "M19 10.5l-1.6 1.4" },
    { d: "M12 15.5c1.6-1.3 1.6-3.2 0-4.5-1.6 1.3-1.6 3.2 0 4.5z" },
  ],
  // Family: a roof over two of its people.
  family: [
    { d: "M3.5 11.5L12 5l8.5 6.5" },
    { d: "M8.5 15a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z" },
    { d: "M15.5 15a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z" },
    { d: "M5.5 20c.4-2 1.6-3.2 3-3.2s2.6 1.2 3 3.2" },
    { d: "M12.5 20c.4-2 1.6-3.2 3-3.2s2.6 1.2 3 3.2" },
  ],
  // My child: growth rings around a seed.
  child: [
    { circle: { cx: 12, cy: 12, r: 9 } },
    { circle: { cx: 12, cy: 12, r: 5.5, opacity: 0.55 } },
    { d: "M12 9.2c1.5 1 1.5 4.6 0 5.6-1.5-1-1.5-4.6 0-5.6z" },
  ],
  // Together: two leaves on one stem.
  together: [
    { d: "M12 21v-7" },
    { d: "M12 14c-4.2 0-7-2.8-7-7 4.2 0 7 2.8 7 7z" },
    { d: "M12 14c4.2 0 7-2.8 7-7-4.2 0-7 2.8-7 7z" },
  ],
  // For you: one leaf.
  foryou: [
    { d: "M12 3c5 3.6 5 11.4 0 15-5-3.6-5-11.4 0-15z" },
    { d: "M12 7.5V21" },
  ],
  // Care: a leaf held in an open hand.
  care: [
    { d: "M3.5 13.5c1.8 4 4.9 6.5 8.5 6.5s6.7-2.5 8.5-6.5" },
    { d: "M12 4c2.8 2.2 2.8 7.3 0 9.5-2.8-2.2-2.8-7.3 0-9.5z" },
  ],
  // Safety: a shield with its mark.
  safety: [
    { d: "M12 3l7 3v5.5c0 4.3-3 7.6-7 9.5-4-1.9-7-5.2-7-9.5V6z" },
    { d: "M12 8.5v4.5" },
    { d: "M12 16.2v.3" },
  ],
});

export function PlaceIcon({
  name,
  size = 22,
  className,
  style,
  "aria-label": ariaLabel,
}: {
  name: PlaceGlyph;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  "aria-label"?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={PLACE_ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      data-place-icon={name}
      className={className ? `place-icon ${className}` : "place-icon"}
      style={{ flexShrink: 0, display: "block", ...style }}
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
      role={ariaLabel ? "img" : undefined}
      focusable="false"
    >
      {PLACE_GLYPH_PATHS[name].map((shape, i) =>
        shape.circle
          ? <circle key={i} cx={shape.circle.cx} cy={shape.circle.cy} r={shape.circle.r} opacity={shape.circle.opacity} />
          : <path key={i} d={shape.d} />,
      )}
    </svg>
  );
}

export default PlaceIcon;
