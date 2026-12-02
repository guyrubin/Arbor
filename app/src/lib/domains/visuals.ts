import type { DomainId } from "./registry";

/**
 * The eight areas' colours: ONE palette for areas, shelves, glyph chips, the
 * portrait's leaves and the area pages (polish 2 Dec, palette stream).
 *
 * Source: the design boards, exactly (AB-Foundations › Colour by role and
 * arbor2030.css `--a-*` / `--a-*-t`; the same hexes run through B-Portrait-D,
 * CAP-Areas and DS-Objects). A colour names the AREA, never the child's state:
 * all eight are the same strength and nothing here reads a count or an answer.
 *
 * - `hue`  the board hue, for fills and marks (leaves, dots, chips, card edges);
 * - `soft` the board tint, for card grounds only;
 * - `ink`  the text colour: the hue itself wherever it clears 4.5:1 on every
 *          paper, the tinted well and its soft. Hands, Moving and Playing
 *          measure under 4.5:1 on the sunk well (4.26, 4.37, 4.48), so those
 *          three take a slightly darker ink of the same hue.
 *
 * index.css declares them as `--arbor-domain-<id>`, `-soft` and `-ink`; this
 * table is their mirror (tokens.test pins one against the other).
 */
export interface DomainColour { hue: string; soft: string; ink: string }

export const DOMAIN_PALETTE: Readonly<Record<DomainId, DomainColour>> = Object.freeze({
  talking: { hue: "#1558c0", soft: "#eef3fb", ink: "#1558c0" },
  moving: { hue: "#0a7a55", soft: "#eaf6f0", ink: "#0a7451" },
  hands: { hue: "#b45309", soft: "#fdf3e6", ink: "#a24b08" },
  thinking: { hue: "#6d28d9", soft: "#f3effd", ink: "#6d28d9" },
  playing: { hue: "#0b766e", soft: "#e8f5f3", ink: "#0a7068" },
  feelings: { hue: "#be185d", soft: "#fcedf4", ink: "#be185d" },
  body: { hue: "#4338ca", soft: "#efeefd", ink: "#4338ca" },
  family: { hue: "#075985", soft: "#e4f1f8", ink: "#075985" },
});

/** The area's hue token (fills and marks). */
export const domainHue = (d: DomainId): string => `var(--arbor-domain-${d})`;
/** The area's text token (AA on every paper and its soft). */
export const domainInk = (d: DomainId): string => `var(--arbor-domain-${d}-ink)`;
/** The area's tint token (card grounds). */
export const domainSoft = (d: DomainId): string => `var(--arbor-domain-${d}-soft)`;

/** A tint key per area: each area is its own tint (no two areas share one). */
export type DomainTint = DomainId;

/** One semantic palette across development areas, shelves and compact glyphs. */
export const DOMAIN_TINT: Readonly<Record<DomainId, DomainTint>> = {
  talking: "talking", moving: "moving", hands: "hands", thinking: "thinking",
  playing: "playing", feelings: "feelings", body: "body", family: "family",
};
