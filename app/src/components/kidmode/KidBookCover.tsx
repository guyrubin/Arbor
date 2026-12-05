/**
 * KidBookCover — B-KID-88 / B-KID-85: ONE book cover for the kid register. The
 * "My books" row on the kid home and the library grid both draw it.
 *
 * - A story with a cover in the child's ONE theme (kidThemeManifest) shows that
 *   cover, portrait, edge to edge.
 * - A story with no hero-free cover in the theme (B-KID-172) gets the kit's
 *   honest fallback: the Studio's reading room picture with the book's title
 *   on a frosted plate and a cloth spine. No emoji, never another theme's
 *   file, never blank paper.
 * - A finished book carries a small "read" mark (a tick in a disc) — never a
 *   count, a star or a score.
 * The title is printed under the cover; it is the button's accessible name.
 * Zero model calls: the art is static and the card is CSS.
 */
import React, { useState } from "react";
import type { HeroPackId } from "../../types";
import { kidArtSrcSet, sharedKidArt, storyCoverArt, type KidArt, type KidThemeId, type StudioArtKey } from "../../lib/kidThemeManifest";
import { storyBookArt } from "../../lib/storyPlateArt";
import "./kidBookCover.css";

/** Legacy pack colours remain available to catalogue callers. The shared
 *  title card itself uses the Studio's paper and cloth materials. */
export const KID_BOOK_TINT: Record<HeroPackId, { page: string; spine: string }> = {
  courage: { page: "var(--arbor-peach-soft)", spine: "var(--arbor-pack-courage)" },
  responsibility: { page: "var(--arbor-yellow-soft)", spine: "var(--arbor-pack-responsibility)" },
  growth: { page: "var(--arbor-clay-soft)", spine: "var(--arbor-pack-growth)" },
  wisdom: { page: "var(--arbor-sky-soft)", spine: "var(--arbor-pack-wisdom)" },
  truth: { page: "var(--arbor-lav-soft)", spine: "var(--arbor-pack-truth)" },
};

/** Row cover width at 390 px: 3.5 covers in view with the 12 px gap. */
export const KID_BOOK_ROW_WIDTH = 116;
export const KID_BOOK_ASPECT = "3 / 4";
/** B-KID-122: covers in the first row (home shelf: 3.5 in view at 390 px;
 *  library: the first row of the grid) load eagerly. */
export const KID_BOOK_EAGER_COUNT = 4;

export interface KidBookCoverProps {
  storyId: string;
  title: string;
  pack: HeroPackId;
  theme: KidThemeId;
  /** The child finished this book (small read mark). */
  read?: boolean;
  /** Accessible label of the read mark (keyed EN + HE by the caller). */
  readLabel: string;
  onOpen: () => void;
  /** "row" = fixed width for the home shelf; "grid" = fills its column. */
  layout: "row" | "grid";
  /** B-KID-122: a cover in the first row loads eagerly (no blank card for
   *  seconds on first paint); the rest stay lazy. */
  eager?: boolean;
  /** KS3-I C8: the Studio plate a title card stands on (KidLibrary varies it, kidBookPlates). */
  plate?: KidBookPlate;
  /** B-BOOK-26: the child's OWN approved portrait (the caller's HeroAvatar),
   *  shown on a title card — a book whose shared cover painted another child
   *  (B-BOOK-31) still shows this child on it. Absent for a hero-less child. */
  hero?: React.ReactNode;
  /** The child's OWN hero as a full figure (their approved sheet's sprite URL) for a title card. */
  figure?: string | null;
}

/** B-KID-172: the kit picture a book without its own hero-free cover stands
 *  on — the Stories reading room (the Studio's own world door, a companion with
 *  an open book, no child), the same honest fallback a Studio game tile uses.
 *  Never another child's painted cover, never another theme's file. */
export function kidBookFallbackArt(theme: KidThemeId | undefined, plate: KidBookPlate = KID_BOOK_PLATES[0]): KidArt | null {
  return theme ? sharedKidArt(theme, plate) : null;
}

/** 5 Dec (the storybook cover): each legacy story's own painted, child-free scene, chosen from
 *  art the app already ships (the storybook worlds, the v1 story plates and Five Smooth Stones'
 *  cover plate). The child's OWN hero stands in it (B-BOOK-26); no other child is ever drawn.
 *  A story not listed keeps the Studio plate below. Static first-party files, zero model calls. */
const W2 = (name: string, position = "50% 50%"): StoryScene => ({ src: `/visuals/worlds/v2/${name}-v2.webp`, src480: `/visuals/worlds/v2/${name}-v2-480.webp`, position });
const V1 = (name: string, position = "50% 50%"): StoryScene => ({ src: `/visuals/stories/v1/${name}-v1.webp`, src480: `/visuals/stories/v1/${name}-v1-480.webp`, position });
export interface StoryScene { src: string; src480: string; position: string }
export const STORY_SCENES: Readonly<Record<string, StoryScene>> = {
  "david-and-goliath": { src: "/visuals/stories/scenes/david-and-goliath-960.webp", src480: "/visuals/stories/scenes/david-and-goliath-480.webp", position: "28% 50%" },
  "moses-and-pharaoh": W2("story-quest", "60% 50%"),
  "the-lion-who-was-afraid": W2("beat-keeper"),
  "noahs-ark": W2("mood-mountain", "62% 50%"),
  "jonah-and-the-great-fish": V1("cloud-orchestra", "30% 50%"),
  "the-dragon-of-responsibility": W2("spell-forge", "40% 50%"),
  "jacob-wrestling-the-angel": V1("lantern-path", "45% 50%"),
  "the-garden-of-forgotten-seeds": W2("pattern-power"),
  "king-solomons-choice": W2("tonight-story", "60% 50%"),
  "the-broken-music-box": W2("sound-lab", "55% 50%"),
  "the-found-acorn-crown": W2("hero-stories", "40% 50%"),
  "the-two-gifts": W2("mimic-studio", "55% 50%"),
  "leave-the-tent": W2("play-together", "35% 50%"),
  "the-two-paths-through-the-meadow": W2("hero-pose", "60% 50%"),
  "the-two-mothers-and-the-quiet-judge": W2("tonight-story", "45% 50%"),
  "the-tyrant-and-the-town": W2("story-quest", "85% 50%"),
  "the-friendly-monster": W2("mind-vault", "40% 50%"),
  "the-lantern-path": V1("lantern-path"),
  "the-cloud-orchestra": V1("cloud-orchestra"),
  "the-little-bridge-builders": V1("little-bridge-builders"),
};

/** KS3-I C8 (UX-8): the shipped, hero-free Studio plates a title card may stand on. The first
 *  (the Stories reading room) is the default; a grid of title cards varies them (kidBookPlates). */
export const KID_BOOK_PLATES = ["studio.portal.stories", "studio.portal.playbank", "studio.portal.studio", "studio.portal.feelings", "studio.room.calm"] as const satisfies readonly StudioArtKey[];
export type KidBookPlate = typeof KID_BOOK_PLATES[number];
/** Each pack starts on its own plate, so a shelf of mixed packs reads as different books. */
const PACK_PLATE: Record<HeroPackId, KidBookPlate> = {
  wisdom: KID_BOOK_PLATES[0], courage: KID_BOOK_PLATES[1], growth: KID_BOOK_PLATES[2], truth: KID_BOOK_PLATES[3], responsibility: KID_BOOK_PLATES[4],
};
/** The crop each plate shows behind the title (the reading room keeps its tuned crop). */
const plateCrop = (plate: KidBookPlate, art: KidArt) => plate === KID_BOOK_PLATES[0] ? "66% 70%" : art.objectPosition;

/** KS3-I C8: the plate for each book in a grid, in reading order: its pack's plate, moved on to
 *  the next plate when the book before it, or the one above it (`columns` back), already shows
 *  it. `columns` is the grid's laid-out column count (KidLibrary measures it: 2 at phone width,
 *  3 or more in the sm+ auto-fit grid). Books with their own cover (`titleCard` false) get none
 *  and break no run. */
export function kidBookPlates(books: readonly { pack: HeroPackId; titleCard: boolean }[], columns = 2): (KidBookPlate | undefined)[] {
  const plates: (KidBookPlate | undefined)[] = [];
  columns = Math.max(1, Math.floor(columns) || 1);
  books.forEach((book, i) => {
    if (!book.titleCard) { plates.push(undefined); return; }
    const near = new Set([plates[i - 1], plates[i - columns]]);
    const start = KID_BOOK_PLATES.indexOf(PACK_PLATE[book.pack]);
    const plate = [...KID_BOOK_PLATES.slice(start), ...KID_BOOK_PLATES.slice(0, start)].find((p) => !near.has(p)) ?? PACK_PLATE[book.pack];
    plates.push(plate);
  });
  return plates;
}

/**
 * The designed title card. B-BOOK-26: with `hero` (the child's OWN approved
 * portrait, badge-less), the card carries it as a disc — ONE composition for
 * the shelf tile and, scaled by `heroSize`, the reader's cover page. Without it
 * (a hero-less child) the card is the complete book.
 * B-KID-172: with `theme`, the card is a picture, not blank paper: the kit's
 * reading room fills it and the title sits on a frosted plate at its foot
 * (the portrait moves to the top corner). Without `theme` (the loading
 * placeholder under a real cover) it stays the pearl paper card.
 */
export function KidBookTitleCard({ title, pack, hero, heroSize = 44, titleSize = 17, theme, plate = KID_BOOK_PLATES[0], storyId, figure }: { title: string; pack: HeroPackId; hero?: React.ReactNode; heroSize?: number; titleSize?: number; theme?: KidThemeId; /** KS3-I C8: the Studio plate behind the title (default: the reading room). */ plate?: KidBookPlate;
  /** The story whose own painted scene the cover stands on (STORY_SCENES), when it has one. */ storyId?: string;
  /** The child's OWN hero, full figure (a sprite URL from their approved sheet), standing in the scene. */ figure?: string | null }) {
  const scene = theme && storyId ? STORY_SCENES[storyId] ?? null : null;
  const art: KidArt | null = scene ? { src: scene.src, src480: scene.src480, width: 960, objectPosition: scene.position, altKey: null, provenanceId: `story-scene:${storyId}`, hasHero: false } : kidBookFallbackArt(theme, plate);
  const standing = !!(art && figure);
  const inset = Math.round(heroSize * 0.09);
  return (
    <span aria-hidden="true" data-kid-studio="" data-kid-book-titlecard="" data-kid-book-fallback-art={art ? "" : undefined} data-kid-book-scene={scene ? storyId : undefined} data-pack={pack} data-kid-book-plate={art && !scene ? plate : undefined} style={{ position: "absolute", inset: 0, display: "block", background: "var(--studio-pearl)" }}>
      {art && <img src={art.src480} srcSet={kidArtSrcSet(art)} sizes="(max-width: 639px) 50vw, 360px" alt="" draggable={false} decoding="async" loading="lazy" data-kid-book-fallback-img="" style={{ position: "absolute", inset: 0, inlineSize: "100%", blockSize: "100%", objectFit: "cover", objectPosition: scene ? scene.position : plateCrop(plate, art) }} />}
      {standing && <span className="kid-book-cover__ground" />}
      {standing && <img src={figure!} alt="" draggable={false} decoding="async" loading="lazy" data-kid-book-own-figure="" className="kid-book-cover__figure" />}
      <span className="kid-book-cover__spine" />
      {art ? (
        <span data-kid-book-title-plate="" style={{ position: "absolute", ...(standing ? { insetBlockStart: 8 } : { insetBlockEnd: 8 }), insetInlineStart: 16, insetInlineEnd: 8, padding: "8px 10px", background: "var(--studio-frost)", border: "1px solid var(--studio-surface)", borderRadius: 12, boxShadow: "0 6px 16px var(--studio-shade)", backdropFilter: "blur(6px)" }}>
          <span data-kid-book-card-title="" style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 3, overflow: "hidden", textAlign: "center", fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: titleSize, lineHeight: 1.15, color: "var(--studio-graphite)" }}>
            {title}
          </span>
        </span>
      ) : (
        <span style={{ position: "absolute", insetBlock: 10, insetInlineStart: 18, insetInlineEnd: 8, display: "grid", placeItems: "center", padding: 10, background: "var(--studio-surface)", border: "1px solid var(--studio-line)", borderRadius: 10 }}>
          <span data-kid-book-card-title="" style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 4, overflow: "hidden", textAlign: "center", fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: titleSize, lineHeight: 1.15, color: "var(--studio-graphite)" }}>
            {title}
          </span>
        </span>
      )}
      {hero && !standing && (
        <span data-kid-book-own-hero="" style={{ position: "absolute", ...(art ? { insetBlockStart: inset + 4, insetInlineStart: 16 + inset } : { insetBlockEnd: inset, insetInlineEnd: inset }), inlineSize: heroSize, blockSize: heroSize, display: "grid", placeItems: "center", overflow: "hidden", borderRadius: 999, background: "var(--studio-surface)", border: "1px solid var(--studio-line)" }}>
          {hero}
        </span>
      )}
    </span>
  );
}

const VISUALLY_HIDDEN: React.CSSProperties = { position: "absolute", inlineSize: 1, blockSize: 1, padding: 0, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 };

/** Only the actual artwork URL that finished loading may fade in. A recycled
 * tile for another book or theme must start on its honest title-card fallback. */
export function isKidCoverLoaded(currentArtSrc: string | null, loadedArtSrc: string | null): boolean {
  return currentArtSrc !== null && currentArtSrc === loadedArtSrc;
}

export function KidBookCover({ storyId, title, pack, theme, read, readLabel, onOpen, layout, eager = false, hero, plate, figure }: KidBookCoverProps) {
  const art = storyCoverArt(theme, storyId);
  const portraitSlot = storyBookArt(theme, storyId)?.cover.heroSlot;
  // B-KID-122: until the picture has loaded the slot shows the book's own
  // title card (Studio paper + title, tokens only), and the picture fades in over
  // it (no fade under reduced motion). The slot's 3:4 box never changes size.
  const [loadedArt, setLoadedArt] = useState<string | null>(null);
  const loaded = isKidCoverLoaded(art?.src480 ?? null, loadedArt);
  const titledCard = !art && layout === "grid";
  return (
    <button
      type="button"
      onClick={onOpen}
      data-kid-book={storyId}
      data-kid-book-layout={layout}
      data-kid-studio=""
      className="play-pressable"
      style={{
        appearance: "none",
        background: "transparent",
        border: "none",
        padding: 0,
        cursor: "pointer",
        textAlign: "start",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        flexShrink: 0,
        inlineSize: layout === "row" ? KID_BOOK_ROW_WIDTH : "100%",
        minBlockSize: 44,
      }}
    >
      <span className="kid-book-cover__object" style={{ position: "relative", display: "block", overflow: "hidden", inlineSize: "100%", aspectRatio: KID_BOOK_ASPECT, background: "var(--studio-pearl)" }}>
        {art ? (
          <>
          <KidBookTitleCard title={title} pack={pack} />
          <img
            src={art.src480}
            srcSet={kidArtSrcSet(art)}
            sizes={layout === "row" ? `${KID_BOOK_ROW_WIDTH}px` : "(max-width: 639px) 50vw, 220px"}
            width={art.width}
            height={Math.round((art.width * 4) / 3)}
            alt=""
            aria-hidden="true"
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            data-kid-book-img={loaded ? "loaded" : "pending"}
            ref={(el) => { if (el && el.complete && el.naturalWidth > 0 && !loaded) setLoadedArt(art.src480); }}
            onLoad={() => setLoadedArt(art.src480)}
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300 motion-reduce:transition-none"
            style={{ objectPosition: art.objectPosition, opacity: loaded ? 1 : 0 }}
          />
          {/* B-BOOK-83: the reviewed plate is child-free. Keep the SAME own
              portrait the caller already supplied on the old title card. */}
          {portraitSlot && hero && <span data-kid-book-own-hero="" style={{ position: "absolute", left: `${portraitSlot.centerX * 100}%`, bottom: `${(1 - portraitSlot.bottom) * 100}%`, transform: "translateX(-50%)", inlineSize: layout === "row" ? 34 : 44, blockSize: layout === "row" ? 34 : 44, display: "grid", placeItems: "center", overflow: "hidden", borderRadius: 999, background: "var(--studio-surface)", border: "1px solid var(--studio-line)" }}>{hero}</span>}
          </>
        ) : (
          <KidBookTitleCard title={title} pack={pack} hero={hero} heroSize={layout === "row" ? 34 : 44} titleSize={layout === "row" ? 13 : 16} theme={theme} plate={plate} storyId={storyId} figure={figure} />
        )}
        {read && (
          <span
            role="img"
            aria-label={readLabel}
            data-kid-book-read=""
            style={{ position: "absolute", insetBlockStart: 6, insetInlineEnd: 6, inlineSize: 26, blockSize: 26, display: "grid", placeItems: "center", borderRadius: 999, background: "var(--studio-surface)", border: "1px solid var(--studio-line)", color: "var(--studio-teal-ink)" }}
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        )}
      </span>
      {/* KS3-I C8: in the grid, a title card already prints the title, so the caption under it is
          kept for the button's accessible name only (visually hidden), never shown twice. */}
      <span data-kid-book-caption={titledCard ? "named" : undefined} style={titledCard ? VISUALLY_HIDDEN : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", fontFamily: "var(--studio-font)", fontWeight: 800, fontSize: "var(--kid-t-label)", lineHeight: 1.2, color: "var(--studio-graphite)" }}>
        {title}
      </span>
    </button>
  );
}
