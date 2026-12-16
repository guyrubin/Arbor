/**
 * BookPage — B-BOOK-04/08: the art layers of one book page, positioned from
 * the ONE pure layout (lib/library/bookPageLayout). Bottom to top (lane B
 * §6.1, matching the art agent's compose.py):
 *   plate → under-overlays (+ their contact shadows) → hero contact shadow
 *   (sole core + soft cast away from the light) → hero sprite (graded a little
 *   toward the plate's colour: 12 % hue pull, 7 % desaturation) → plate
 *   occluders (a patch of the plate redrawn over the hero: p8's water) → fg →
 *   over-overlays → repair tap targets.
 * - A PRINT replaces plate + shadow + sprite with one image in the same rect
 *   (overlays still draw over it).
 * - The plate keeps its aspect: wide = the whole plate; stacked = the 3:4
 *   window (the plate image is wider and clipped by the window).
 * - The hero sprite fills its box (the box IS the sprite when the sheet's
 *   manifest measured it; else contain, bottom centre), flipped by facing; it
 *   takes one quiet breath (scale 1 → 1.012 → 1) and enters in 280 ms; static under
 *   reduced motion (bookReader.css).
 * - A missing sprite or plate never crashes: plates fall back through their
 *   sources (real → DEV placeholder), a missing sprite is hidden with one
 *   console warning.
 * - The art is NOT mirrored in Hebrew (v1).
 */
import { useEffect, useState, type CSSProperties } from "react";
import { Icon } from "../ui/Icon";
import { PointingHand } from "./BookParts";
import { itemHitBox, overlayRect, type BookPageLayout, type Rect, type ShadowEllipse } from "../../lib/library/bookPageLayout";
import type { PageOverlay, PlateOccluder } from "../../lib/library/types";

export interface BookPageItem {
  id: string;
  x: number;
  y: number;
  done: boolean;
  label: string;
}

export type BookPageOverlay = PageOverlay & { srcs: readonly string[]; hidden?: boolean; hop?: boolean };

export interface BookPageProps {
  layout: BookPageLayout;
  /** Plate sources to try in order (or the print, when one replaces the art). */
  plateSrcs: readonly string[];
  /** True when plateSrcs is a print: no sprite, no shadow. */
  printed?: boolean;
  /** An art state's plate (v2, p9 "the soldiers rise"): cross-fades in over
   *  the plate, under the hero. */
  statePlateSrcs?: readonly string[] | null;
  statePlateKey?: string;
  /** Foreground occluder (alpha), drawn over the hero. */
  fgSrc?: string;
  heroSrc: string | null;
  onHeroFailed?: (src: string) => void;
  /** Changes when the page or pose changes (re-runs the enter motion). */
  heroKey: string;
  /** The plate's mean colour under the hero (grade). */
  tint?: readonly [number, number, number];
  overlays?: readonly BookPageOverlay[];
  occluders?: readonly PlateOccluder[];
  items?: readonly BookPageItem[];
  onItem?: (id: string) => void;
  onArtTap?: () => void;
  artTapLabel?: string;
  /** A hand marks a gesture the story waits for. Automatic cues stay quiet. */
  waitingForTap?: boolean;
  pictureLabel: string;
  /** A missing shared picture can be retried without restarting the story.
   * No substitute scene or new child identity is fabricated. */
  pictureRecovery?: {
    pending: boolean;
    attempt: number;
    unavailableLabel: string;
    retryLabel: string;
    onRetry: () => void;
  };
}

const px = (n: number) => `${Math.round(n * 10) / 10}px`;

function rel(r: Rect, art: Rect): CSSProperties {
  return { left: px(r.x - art.x), top: px(r.y - art.y), width: px(r.w), height: px(r.h) };
}

function ellipseStyle(e: ShadowEllipse, art: Rect): CSSProperties {
  return {
    left: px(e.cx - e.rx - art.x),
    top: px(e.cy - e.ry - art.y),
    width: px(e.rx * 2),
    height: px(e.ry * 2),
    opacity: e.opacity,
    filter: `blur(${px(e.blur)})`,
  };
}

/** An <img> that walks a list of sources on error; renders nothing when all fail. */
function FallbackImg({ srcs, className, style, onAllFailed }: { srcs: readonly string[]; className?: string; style?: CSSProperties; onAllFailed?: () => void }) {
  const [i, setI] = useState(0);
  const key = srcs.join("|");
  useEffect(() => setI(0), [key]);
  if (i >= srcs.length) return null;
  return (
    <img
      key={srcs[i]}
      src={srcs[i]}
      alt=""
      draggable={false}
      decoding="async"
      className={className}
      style={style}
      onError={() => {
        if (i + 1 >= srcs.length) onAllFailed?.();
        setI(i + 1);
      }}
    />
  );
}

const warned = new Set<string>();

/** The opaque mask for a feathered rect (sides + bottom `f`, top `ft`, px). */
function featherMask(f: number, ft: number): CSSProperties {
  const solid = "var(--arbor-ink)";
  const v = `linear-gradient(to bottom, transparent 0, ${solid} ${px(ft)}, ${solid} calc(100% - ${px(f)}), transparent 100%)`;
  const h = `linear-gradient(to right, transparent 0, ${solid} ${px(f)}, ${solid} calc(100% - ${px(f)}), transparent 100%)`;
  return { maskImage: `${v}, ${h}`, WebkitMaskImage: `${v}, ${h}`, maskComposite: "intersect", WebkitMaskComposite: "source-in" };
}

export function BookPage({ layout, plateSrcs, printed = false, statePlateSrcs = null, statePlateKey, fgSrc, heroSrc, onHeroFailed, heroKey, tint, overlays = [], occluders = [], items = [], onItem, onArtTap, artTapLabel, waitingForTap, pictureLabel, pictureRecovery }: BookPageProps) {
  const { art, plate, hero, shadow } = layout;
  const plateKey = JSON.stringify([plateSrcs, pictureRecovery?.attempt ?? 0]);
  const [failedPlate, setFailedPlate] = useState<string | null>(null);
  const pictureUnavailable = !!pictureRecovery && !pictureRecovery.pending && (plateSrcs.length === 0 || failedPlate === plateKey);
  const compactRecovery = art.w < 220 || art.h < 170 || (layout.pageType === "cover" && art.h < 360);
  // Cover art is not mirrored in Hebrew. Keep a short-cover control in the
  // physical margin opposite the title, above the separate Open control.
  const recoverySide = layout.pageType === "cover" && layout.textPage.x - art.x < 52 ? "right" : "left";
  const [heroMissing, setHeroMissing] = useState(false);
  useEffect(() => setHeroMissing(false), [heroSrc]);
  const showHero = !printed && !!hero && !!heroSrc && !heroMissing;

  // B-BOOK-26: the one overlay rule, shared with the canvas twin (lib/shareCard "bookPage").
  const overlayBox = (o: BookPageOverlay): Rect => overlayRect(o, plate);
  // Hanging pieces share one pivot. A repaired felt piece travels from its
  // painted location to its final box even after the viewport changes.
  const hanging = overlays.filter((o) => o.motion === "swing" && !o.hidden).map(overlayBox);
  const pivotX = (Math.min(...hanging.map((b) => b.x)) + Math.max(...hanging.map((b) => b.x + b.w))) / 2;
  const pivotY = Math.min(...hanging.map((b) => b.y));
  const motionStyle = (o: BookPageOverlay, b: Rect): CSSProperties => {
    if (o.hidden) return {};
    if (o.motion === "swing") return { transformOrigin: `${px(pivotX - b.x)} ${px(pivotY - b.y)}` };
    if (o.motion !== "settle" || !o.showWhen?.done || !b.h) return {};
    const before = overlays.find((prev) => prev.showWhen && !prev.showWhen.done && prev.showWhen.item === o.showWhen?.item);
    if (!before) return {};
    const from = overlayBox(before);
    return {
      "--bk-piece-x": px(from.x + from.w / 2 - b.x - b.w / 2),
      "--bk-piece-y": px(from.y + from.h / 2 - b.y - b.h / 2),
      "--bk-piece-size": from.h / b.h,
    } as CSSProperties;
  };
  const renderOverlay = (o: BookPageOverlay) => {
    const b = overlayBox(o);
    const ground = !o.hidden && o.shadow && o.anchor !== "center";
    const fw = b.w * 0.8;
    return (
      <div key={o.id} className="bk-overlay-wrap" data-book-overlay={o.id} data-hidden={o.hidden ? "" : undefined} data-hop={o.hop && !o.motion ? "" : undefined} data-motion={o.motion}>
        {ground && (
          <div
            className="bk-shadow"
            aria-hidden="true"
            style={ellipseStyle({ cx: plate.x + o.x * plate.w, cy: plate.y + o.y * plate.h, rx: fw * 0.56, ry: Math.max(2, fw * 0.05), opacity: 0.8 * (o.shadow ?? 0), blur: Math.max(2, fw * 0.04) }, art)}
          />
        )}
        <div className="bk-overlay" style={{ ...rel(b, art), ...motionStyle(o, b) }}>
          <FallbackImg srcs={o.srcs} className="bk-fill-contain" style={o.rotate ? { transform: `rotate(${o.rotate}deg)` } : undefined} />
        </div>
      </div>
    );
  };

  const tintStyle: CSSProperties | undefined =
    tint && heroSrc
      ? {
          backgroundColor: `rgb(${tint[0]}, ${tint[1]}, ${tint[2]})`,
          maskImage: `url("${heroSrc}")`,
          WebkitMaskImage: `url("${heroSrc}")`,
          maskSize: "contain",
          WebkitMaskSize: "contain",
          maskRepeat: "no-repeat",
          WebkitMaskRepeat: "no-repeat",
          maskPosition: "50% 100%",
          WebkitMaskPosition: "50% 100%",
        }
      : undefined;

  return (
    <div className="bk-art" data-book-art="" data-printed={printed ? "" : undefined} data-picture-unavailable={pictureUnavailable ? "" : undefined} style={{ left: px(art.x), top: px(art.y), width: px(art.w), height: px(art.h) }}>
      <div className="bk-plate" data-book-plate="" role="img" aria-label={pictureLabel} aria-live="polite" aria-atomic="true" style={rel(plate, art)}>
        {/* a print is drawn "cover" into the PLATE's rect (its 3:2 vs the plate's
            1.49 differs by < 1 %): the frame never jumps between print and composite */}
        <FallbackImg key={plateKey} srcs={plateSrcs} className={printed ? "bk-fill-cover" : "bk-fill"} onAllFailed={() => setFailedPlate(plateKey)} />
        {statePlateSrcs && statePlateSrcs.length > 0 && (
          <div key={statePlateKey} className="bk-state-plate" data-book-state-plate={statePlateKey ?? ""}>
            <FallbackImg srcs={statePlateSrcs} className="bk-fill" />
          </div>
        )}
      </div>
      {overlays.filter((o) => o.z === "under").map(renderOverlay)}
      {showHero && shadow && (
        <>
          <div className="bk-shadow" data-book-shadow="spill" aria-hidden="true" style={ellipseStyle(shadow.cast, art)} />
          <div className="bk-shadow" data-book-shadow="core" aria-hidden="true" style={ellipseStyle(shadow, art)} />
        </>
      )}
      {showHero && hero && heroSrc && (
        <div className="bk-hero" data-book-hero="" style={rel(hero, art)}>
          <div key={heroKey} className="bk-hero-enter">
            <div className="bk-hero-breathe">
              <div className="bk-hero-art" style={hero.flip ? { transform: "scaleX(-1)" } : undefined}>
                <img
                  key={heroSrc}
                  src={heroSrc}
                  alt=""
                  draggable={false}
                  className="bk-hero-img"
                  onError={() => {
                    if (onHeroFailed) {
                      onHeroFailed(heroSrc);
                      return;
                    }
                    if (!warned.has(heroSrc)) {
                      warned.add(heroSrc);
                      console.warn("[book] hero sprite missing — the page renders without the hero");
                    }
                    setHeroMissing(true);
                  }}
                />
                {tintStyle && <div className="bk-hero-tint" aria-hidden="true" style={tintStyle} />}
              </div>
            </div>
          </div>
        </div>
      )}
      {showHero &&
        occluders.map((o, i) => {
          const r: Rect = { x: plate.x + o.box[0] * plate.w, y: plate.y + o.box[1] * plate.h, w: (o.box[2] - o.box[0]) * plate.w, h: (o.box[3] - o.box[1]) * plate.h };
          return (
            <div
              key={i}
              className="bk-occluder"
              data-book-occluder=""
              aria-hidden="true"
              style={{
                ...rel(r, art),
                opacity: o.opacity,
                backgroundImage: plateSrcs.map((u) => `url("${u}")`).join(", "),
                backgroundSize: plateSrcs.map(() => `${px(plate.w)} ${px(plate.h)}`).join(", "),
                backgroundPosition: plateSrcs.map(() => `${px(-(r.x - plate.x))} ${px(-(r.y - plate.y))}`).join(", "),
                ...featherMask(o.feather * plate.h, o.featherTop * plate.h),
              }}
            />
          );
        })}
      {fgSrc && !printed && (
        <div className="bk-plate" style={rel(plate, art)} aria-hidden="true">
          <FallbackImg srcs={[fgSrc]} className="bk-fill" />
        </div>
      )}
      {overlays.filter((o) => o.z !== "under").map(renderOverlay)}
      {onArtTap && !pictureUnavailable && art.h > 0 && (
        <button type="button" className="bk-art-action" data-book-art-action=""
          data-wait-for-tap={waitingForTap ? "" : undefined}
          aria-label={artTapLabel ?? pictureLabel} onClick={onArtTap}>
          {waitingForTap && <span aria-hidden="true"><PointingHand /></span>}
        </button>
      )}
      {items.map((it) => {
        const at = { x: plate.x + it.x * plate.w - art.x, y: plate.y + it.y * plate.h - art.y };
        // Wave 11: the focusable hit area sits wholly inside the picture, so a
        // keyboard focus on an item at the picture's edge never scrolls it;
        // the ring stays on the painted thing.
        const hit = itemHitBox(at, art);
        return (
          <button
            key={it.id}
            type="button"
            className="bk-item"
            data-book-item={it.id}
            data-done={it.done ? "" : undefined}
            aria-label={it.label}
            aria-pressed={it.done}
            disabled={it.done}
            onClick={(e) => {
              e.stopPropagation();
              onItem?.(it.id);
            }}
            style={{ left: px(hit.x), top: px(hit.y) }}
          >
            <span className="bk-item-ring" aria-hidden="true" style={hit.dx || hit.dy ? { left: px(10 + hit.dx), top: px(10 + hit.dy), right: px(10 - hit.dx), bottom: px(10 - hit.dy) } : undefined} />
          </button>
        );
      })}
      {pictureUnavailable && pictureRecovery && (
        <div className="bk-picture-recovery" data-book-picture-recovery="" data-compact={compactRecovery ? "" : undefined} data-cover-side={recoverySide}>
          <span className="bk-picture-mark" aria-hidden="true"><Icon name="auto_stories" size={30} /></span>
          <p role="status">{pictureRecovery.unavailableLabel}</p>
          <button type="button" data-book-picture-retry="" aria-label={pictureRecovery.retryLabel} onClick={(e) => {
            e.stopPropagation();
            pictureRecovery.onRetry();
          }}><Icon name="replay" size={22} /><span className="bk-picture-retry-label">{pictureRecovery.retryLabel}</span></button>
        </div>
      )}
    </div>
  );
}

export default BookPage;
