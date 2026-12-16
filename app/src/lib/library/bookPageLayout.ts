/**
 * lib/library/bookPageLayout — B-BOOK-03 (+ RULINGS ruling 6, fix round 1):
 * ONE pure function returns every rect of a book page for a box (lane B §6.1).
 * No DOM: the React renderer (components/library/BookPage + BookReader)
 * positions its layers from it; a canvas twin for export can reuse it later.
 *
 * Wide (box >= 900 px and landscape; target 1920x1080):
 * - facing (every story page in the proof): an open book. The art page holds
 *   the WHOLE plate at its own aspect (never stretched, never cropped) inside
 *   a thin paper margin; the paper text page sits beside it. In Hebrew the
 *   text page goes on the left (the art itself is NOT mirrored). The decision
 *   page widens its text page so three LARGE picture cards (>= 300 px at
 *   1920) sit in a row without the words dropping under the type token.
 * - spread: honoured ONLY when the words (and the page controls) fit entirely
 *   inside the plate's authored calm `textRect`; otherwise facing (fix round
 *   1: a card floating over the art read as a slideshow).
 * - the decision page (fix round 2) is the SAME book as every other page: the
 *   same art page, text column and type rule. Its choice cards go BELOW the
 *   words when they fit there with pictures >= ~150 px tall ("below"); else
 *   the page has a second state ("second"): first the words with a Choose toy,
 *   then the same page with the three cards filling the text page.
 * - cover: the whole plate is the book's front; the title, the name line and
 *   the cover line are set in the plate's calm band (`textRect`) with no card,
 *   and ONE Open toy sits under the plate. If the title does not fit the band
 *   the cover is a facing title page (large title, name line, cover line, Open).
 * The book type is the largest that fits the words (estimated), floored at the
 * --kid-t-book token (a dense page at 1280 may step down at most 4 px).
 *
 * Narrow / portrait (target 375x812): stacked — a 3:4 window of the plate on
 * top (never under 300 px wide), the words on a paper sheet below. The window
 * centre is the page's phoneCrop (else the plate's authored window), moved
 * only as far as needed to hold the hero, the after-repair hero and every
 * repair item — and then (wave 8) far enough that no companion cut-out is
 * cut at its edge. The decision page's cards never cover the art (or the hero):
 * on a phone they take the sheet's place after the words (two states). In the
 * cards state the window yields height (to nothing on a landscape phone) until
 * the three cards have pictures a child can see and labels that do not wrap
 * into a column: the iPhone's visible height (~664 px under Safari's bars), not
 * the 812 px emulator, is the box that has to work.
 *
 * A phone held sideways (landscape, under 900 px wide) is an open book too
 * (facing), never the portrait stack: the stack put a 400 px window in a
 * 334 px stage and the words, Choose and the cards fell off the screen. Its
 * text page may run wider than a page is tall, and its cards state uses the
 * whole book (the picture steps aside) so three cards sit in a row large.
 */
import type { BookLang, Page, Slot } from "./types";

export interface Box {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the text page / panel has to hold. */
export interface LayoutContent {
  /** Characters per paragraph, the name filled in. */
  paras: readonly number[];
  /** Choice cards in a row under the words (the decision page). */
  choices?: number;
  /** The repair prompt row (a repair page before it is done). */
  prompt?: boolean;
  /** Characters of a title set above the words (the cover). */
  title?: number;
  /** The decision page shows its cards (the second state), not its words. */
  choosing?: boolean;
  /** The closing page reserves both actions and the grown-up toggle. */
  ending?: boolean;
  /** Wave 9 (phones): every state a repair page passes through (the prompt
   *  with none, some and — repaired — all of its items done), the current one
   *  included. The stacked picture is sized for the tightest of them, so its
   *  window never changes size or place when a flower is sewn on. */
  repairStates?: readonly LayoutContent[];
  /** The closing page's actions (Read again, Close and, in Kid Mode, the
   *  hand-off; bedtime has only Close). Default 2. A stacked ending sets them
   *  one per row, so each one is a row of height the sheet must hold. */
  actions?: number;
}

export interface LayoutPlate {
  width: number;
  height: number;
  window?: { cx: number };
  textZone?: "inline-start" | "inline-end" | "bottom";
}

export interface LayoutOpts {
  /** Lay the page out as the book's cover. */
  cover?: boolean;
  /** The plate (default: the 1536x1024 master, centred window). */
  plate?: LayoutPlate;
  /** The slot to place (default: page.hero). */
  slot?: Slot | null;
  content?: LayoutContent;
  /** Sprite box width / height when the sheet gives no anchor. The sprite is
   *  drawn contain + bottom-centre in it, so a square box holds any pose at
   *  full height (conservative). */
  heroBoxAspect?: number;
  /** The sheet's measured sprite geometry per pose (the art agent's anchor:
   *  the centre of the lowest opaque band). Known = the box IS the sprite. */
  anchorOf?: AnchorOf;
  /** Stacked only (wave 6): pixels the picture gives up because the reader
   *  measured the real words and controls taller than the estimate. Never
   *  below the short-phone floor (`stackedArtFloors`). */
  artGive?: number;
  /** Wide facing only (wave 7): the first text-page width to try because the reader
   *  measured the real words (a Hebrew cover title wrapping word by word)
   *  taller than the estimate. Each step gives the words a wider page. */
  widen?: number;
}

/** A sprite's geometry: aspect = width / height of the (tight) image; footX =
 *  the feet-band centre and footW = its width, as fractions of the width. */
export interface SpriteAnchor {
  aspect: number;
  footX: number;
  footW: number;
}
export type AnchorOf = (pose: string) => SpriteAnchor | undefined;

/** How the choice cards sit on the text page. "below" = under the words;
 *  "second" = a second state of the page (words first, then the cards). The
 *  arrangement: "threeDown" = three-down, picture beside the label; "grid21" = two
 *  over one, label under the picture; "row" = three across. */
export interface ChoicePlan {
  mode: "below" | "second";
  arrangement: "threeDown" | "grid21" | "row";
  picW: number;
  picH: number;
  cardW: number;
  cardH: number;
  gap: number;
  /** "second": the text page's padding in that state (tighter, so the cards
   *  can be large); the reader applies it while the cards show. */
  pad?: { inline: number; block: number };
}

export interface ShadowEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  opacity: number;
  /** Gaussian blur radius, px. */
  blur: number;
}

export interface HeroRect extends Rect {
  flip: boolean;
  /** The whole sprite box lies inside the visible art window. */
  inWindow: boolean;
}

export interface BookPageLayout {
  mode: "wide" | "stacked";
  /** The page type actually laid out (a spread or a cover may fall back to facing). */
  pageType: "facing" | "spread" | "cover";
  dir: "ltr" | "rtl";
  /** The open book / framed plate (wide) or the column (stacked). */
  book: Rect;
  /** The paper page that holds the art (wide) — equals `art` when stacked. */
  artPage: Rect;
  /** The visible art window. */
  art: Rect;
  /** The full plate image (extends past `art` when stacked; clipped by it). */
  plate: Rect;
  /** The visible window in plate fractions. */
  crop: { x0: number; x1: number };
  /** The paper page / panel / sheet that holds the words and the controls. */
  textPage: Rect;
  /** The content box inside the text page's padding. */
  text: Rect;
  pad: { inline: number; block: number };
  typePx: number;
  lineHeight: number;
  titlePx: number;
  /** Height reserved at the bottom of the text box for the page controls. */
  navPx: number;
  /** A dense stacked page uses 56 px controls to preserve readable words. */
  compactNav?: boolean;
  /** Stacked (wave 6): the picture is shorter than the 3:4 window at its
   *  300 px floor so the whole page fits a short phone without scrolling. The
   *  window keeps its width and shows more of the plate (never letterboxed). */
  short?: boolean;
  /** Stacked: how many more pixels the picture can give (`artGive`) before it
   *  reaches the short-phone floor; 0 when it cannot give any more. */
  artGiveRoom?: number;
  /** Stacked (wave 7): an upright tablet. The column is a framed book page
   *  inside the stage's margins; the picture fills its width and shows the
   *  WHOLE plate or a window up to square (never stretched, never letterboxed). */
  tablet?: boolean;
  /** Wide facing (wave 7): how many more text-page widths the reader may try
   *  (`widen`) when it measures the real words taller than the estimate. */
  widenRoom?: number;
  /** Wide facing: the text-page width in use (pass `widthStep + 1` as `widen`
   *  for the next wider page). */
  widthStep?: number;
  /** Height of the choice-card row (0 when none), and one card's width and
   *  picture height. */
  cardsPx: number;
  cardW: number;
  cardPicH: number;
  /** Stacked: how far the sheet rides up over the art (0 since fix round 2). */
  sheetOverlap: number;
  /** The decision page's cards: where they go and how big they are. */
  choicePlan: ChoicePlan | null;
  /** Cover: the rect of the ONE Open toy (under the plate). */
  openRect?: Rect;
  hero: HeroRect | null;
  /** The hero's body (narrower than the sprite box) — what a panel avoids. */
  heroBody: Rect | null;
  /** Contact shadow (scripts' compositor): a dark core hugging the soles + a
   *  soft cast away from the light. */
  shadow: (ShadowEllipse & { cast: ShadowEllipse }) | null;
  /** The physical side of a facing text page that touches the spine. */
  spine: "left" | "right";
  /** False when the words could not be fitted at the floor size. The reader
   *  keeps readable type and lets the complete paper page scroll. */
  fits: boolean;
}

export const SPREAD_MIN_WIDTH = 900;
const MASTER: LayoutPlate = { width: 1536, height: 1024 };
const PHONE_WINDOW = 3 / 4; // width / height of the stacked art window
const CROP_MARGIN = 0.02; // fraction of the plate width kept around the hero
const ITEM_RADIUS = 0.03; // half-size of a repair item's tap target (plate widths)
const BODY_ASPECT = 0.6; // the hero's body box, width / height

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The --kid-t-book token at this viewport width: clamp(20px, 16px + 0.8vw, 26px). */
export function kidBookTokenPx(viewportWidth: number): number {
  return clamp(16 + 0.008 * viewportWidth, 20, 26);
}

/** Average advance of a book-voice character, in em, with line-break waste. */
const CHAR_EM = 0.54;

/** Estimated height of paragraphs set in `width` px at `type` px. */
export function estimateTextHeight(paras: readonly number[], width: number, type: number, lineHeight: number): number {
  if (width <= 0) return Infinity;
  const perLine = Math.max(1, Math.floor(width / (type * CHAR_EM)));
  const lines = paras.reduce((n, chars) => n + Math.max(1, Math.ceil(chars / perLine)), 0);
  const gaps = Math.max(0, paras.length - 1) * type * 0.6;
  return lines * type * lineHeight + gaps;
}

function titleHeight(chars: number, width: number, titlePx: number): number {
  if (!chars) return 0;
  const perLine = Math.max(1, Math.floor(width / (titlePx * 0.56)));
  return Math.ceil(chars / perLine) * titlePx * 1.12 + titlePx * 0.5;
}

function anchorFor(c: Pick<Ctx, "anchorOf" | "boxAspect">, slot: Slot | null | undefined): SpriteAnchor & { known: boolean } {
  const a = slot ? c.anchorOf?.(slot.pose) : undefined;
  return a ? { ...a, known: true } : { aspect: c.boxAspect, footX: 0.5, footW: 0.45, known: false };
}

function heroRect(slot: Slot | null | undefined, plate: Rect, art: Rect, a: SpriteAnchor): HeroRect | null {
  if (!slot) return null;
  const h = slot.scale * plate.h;
  const w = h * a.aspect;
  const x = plate.x + slot.x * plate.w - a.footX * w;
  const y = plate.y + slot.y * plate.h - h;
  const eps = 0.5;
  const inWindow = x >= art.x - eps && x + w <= art.x + art.w + eps && y >= art.y - eps && y + h <= art.y + art.h + eps;
  return { x, y, w, h, flip: slot.facing === "left", inWindow };
}

/** What a text panel must not cover: the sprite itself when its geometry is
 *  measured, else a body-width estimate. */
function bodyRect(slot: Slot | null | undefined, plate: Rect, a: SpriteAnchor & { known: boolean }): Rect | null {
  if (!slot) return null;
  const h = slot.scale * plate.h;
  if (a.known) {
    const w = h * a.aspect;
    return { x: plate.x + slot.x * plate.w - a.footX * w, y: plate.y + slot.y * plate.h - h, w, h };
  }
  const w = h * BODY_ASPECT;
  return { x: plate.x + slot.x * plate.w - w / 2, y: plate.y + slot.y * plate.h - h, w, h };
}

/** The art agent's contact shadow (compose.py `shadow`), as two ellipses:
 *  a dark core under the soles (alpha .92 x strength, blur .03 w) and a soft
 *  cast offset away from the light (alpha .59 x strength, blur .12 w), where
 *  w = the feet band's width. */
function shadowFor(slot: Slot | null | undefined, plate: Rect, hero: HeroRect | null, a: SpriteAnchor): BookPageLayout["shadow"] {
  if (!slot || !hero) return null;
  const s = slot.shadow ?? 0.8;
  const dx = slot.lightDx ?? 0.8;
  const w = Math.max(6, a.footW * hero.w);
  const fx = plate.x + slot.x * plate.w;
  const fy = plate.y + slot.y * plate.h;
  return {
    cx: fx,
    cy: fy + 0.01 * w,
    rx: w * 0.56,
    ry: Math.max(2, w * 0.035),
    opacity: Math.min(1, 0.92 * s),
    blur: Math.max(2, w * 0.03),
    cast: {
      cx: fx + dx * 0.715 * w,
      cy: fy + 0.011 * w,
      rx: w * (0.55 + 0.26 * Math.abs(dx)),
      ry: w * 0.121,
      opacity: Math.min(1, 0.59 * s),
      blur: Math.max(6, w * 0.12),
    },
  };
}

/** A point of the plate (fractions) in box coordinates. */
export function platePoint(l: Pick<BookPageLayout, "plate">, fx: number, fy: number): { x: number; y: number } {
  return { x: l.plate.x + fx * l.plate.w, y: l.plate.y + fy * l.plate.h };
}

/** The window centre the page asks for: the page override, else the plate's
 *  authored window, else the middle. */
export function windowCentre(page: Page, plate?: LayoutPlate): number {
  return page.phoneCrop ?? plate?.window?.cx ?? 0.5;
}

/** The intervals (plate-width fractions) the phone window must hold: the
 *  hero now, the hero after the repair, and every repair item where the child
 *  taps it. Later intervals win when they cannot all fit; the page's own hero
 *  is applied last, so it always wins. */
function requiredIntervals(page: Page, slot: Slot | null | undefined, plateAspect: number, anchorOf?: AnchorOf): [number, number][] {
  const out: [number, number][] = [];
  for (const it of page.repair?.items ?? []) out.push([it.x - ITEM_RADIUS, it.x + ITEM_RADIUS]);
  for (const s of [page.repair?.heroAfter, page.hero, slot]) {
    if (!s) continue;
    const a = anchorOf?.(s.pose) ?? { aspect: 1, footX: 0.5, footW: 0.45 };
    const w = (s.scale * a.aspect) / plateAspect;
    out.push([s.x - a.footX * w, s.x + (1 - a.footX) * w]);
  }
  return out;
}

/** The phone window [x0, x1] (plate fractions): centred on the authored
 *  window, moved only as far as needed so the required intervals (+ margin)
 *  are inside. */
export function phoneWindow(page: Page, slot: Slot | null | undefined, plate: LayoutPlate, anchorOf?: AnchorOf): { x0: number; x1: number } {
  const aspect = plate.width / plate.height;
  const wf = Math.min(1, PHONE_WINDOW / aspect);
  let cx = clamp(windowCentre(page, plate), wf / 2, 1 - wf / 2);
  for (const [lo0, hi0] of requiredIntervals(page, slot, aspect, anchorOf)) {
    const lo = lo0 - CROP_MARGIN;
    const hi = hi0 + CROP_MARGIN;
    if (lo < cx - wf / 2) cx = lo + wf / 2;
    if (hi > cx + wf / 2) cx = hi - wf / 2;
  }
  cx = clamp(cx, wf / 2, 1 - wf / 2);
  return { x0: cx - wf / 2, x1: cx + wf / 2 };
}

interface Ctx {
  page: Page;
  box: Box;
  plate: LayoutPlate;
  aspect: number;
  slot: Slot | null | undefined;
  boxAspect: number;
  anchorOf?: AnchorOf;
  content: LayoutContent;
  lineHeight: number;
  dir: "ltr" | "rtl";
  tokenPx: number;
  floors: number[];
  cover: boolean;
  /** A phone held sideways (isSidewaysPhone). */
  sideways: boolean;
  /** Wide facing: text-page widths to skip (LayoutOpts.widen). */
  widen: number;
}

/** Largest type in [max, floor] whose words fit in the room left at this width. */
function fitType(c: Ctx, width: number, room: (type: number) => number, max: number, floor: number): number {
  for (let type = max; type >= floor; type--) if (estimateTextHeight(c.content.paras, width, type, c.lineHeight) <= room(type)) return type;
  return 0;
}

const PLAN_GAP = 10;
const PLAN_PAD = 4;
const PLAN_LABEL_W = 120;
const PLAN_LABEL_H = 54;
const PIC_ASPECT = 3 / 4; // pictures are 4:3

/** The largest picture three choice cards can have in a w x h box.
 *  `minAcrossPic`: a card whose label sits UNDER its picture ("grid21",
 *  "row") is only a candidate when the picture (= the label's width) is at
 *  least this wide; a narrower one wraps "Wear the king's armour" into a
 *  column of single words (the phone's cards state). */
export function planChoices(w: number, h: number, mode: ChoicePlan["mode"], n = 3, opts: { minAcrossPic?: number } = {}): ChoicePlan | null {
  if (w <= 0 || h <= 0) return null;
  const g = PLAN_GAP;
  const pd = PLAN_PAD;
  const cand: ChoicePlan[] = [];
  // three-down, picture beside the label
  {
    const byH = ((h - (n - 1) * g) / n - 2 * pd) / PIC_ASPECT;
    const byW = w - PLAN_LABEL_W - 3 * pd;
    const picW = Math.floor(Math.min(byH, byW));
    if (picW > 0) cand.push({ mode, arrangement: "threeDown", picW, picH: Math.floor(picW * PIC_ASPECT), cardW: Math.floor(w), cardH: Math.ceil(picW * PIC_ASPECT + 2 * pd), gap: g });
  }
  // two over one, label under the picture
  if (n === 3) {
    const byW = (w - g) / 2 - 2 * pd;
    const byH = ((h - g) / 2 - 2 * pd - PLAN_LABEL_H) / PIC_ASPECT;
    const picW = Math.floor(Math.min(byW, byH));
    if (picW > 0) cand.push({ mode, arrangement: "grid21", picW, picH: Math.floor(picW * PIC_ASPECT), cardW: picW + 2 * pd, cardH: Math.ceil(picW * PIC_ASPECT + 2 * pd + PLAN_LABEL_H), gap: g });
  }
  // three across
  {
    const byW = (w - (n - 1) * g) / n - 2 * pd;
    const byH = (h - 2 * pd - PLAN_LABEL_H) / PIC_ASPECT;
    const picW = Math.floor(Math.min(byW, byH));
    if (picW > 0) cand.push({ mode, arrangement: "row", picW, picH: Math.floor(picW * PIC_ASPECT), cardW: picW + 2 * pd, cardH: Math.ceil(picW * PIC_ASPECT + 2 * pd + PLAN_LABEL_H), gap: g });
  }
  const minAcross = opts.minAcrossPic ?? 0;
  return cand.filter((c) => c.arrangement === "threeDown" || c.picW >= minAcross).sort((a, b) => b.picW - a.picW)[0] ?? null;
}

/** Phone cards state: the smallest picture a choice card may have, and the
 *  narrowest label a card with its label under the picture may have. */
export const PHONE_CARD_PIC_MIN = 96;
const PHONE_ACROSS_PIC_MIN = 150;
/** The gap between the cards and the nav row on the phone sheet (CSS gap). */
const SHEET_GAP = 10;

/** The second state's controls row (the "This one!" toy). */
const SECOND_NAV = 88;
const SECOND_PAD = 24;

/** The decision page's plan: below the words when the pictures can be at
 *  least `minPicH` tall there, else the page's second state — the whole
 *  text page (tighter padding) for the cards. */
function decisionPlan(content: LayoutContent, textW: number, textH: number, navPx: number, wordsH: number, minPicH: number, allowBelow: boolean, page?: { w: number; h: number }): ChoicePlan | null {
  if (!content.choices) return null;
  const roomBelow = textH - navPx - wordsH - 24;
  const below = allowBelow ? planChoices(textW, roomBelow, "below", content.choices) : null;
  if (below && below.picH >= minPicH) return below;
  if (page) {
    const second = planChoices(page.w - 2 * SECOND_PAD, page.h - 2 * SECOND_PAD - SECOND_NAV, "second", content.choices);
    return second ? { ...second, pad: { inline: SECOND_PAD, block: SECOND_PAD } } : null;
  }
  return planChoices(textW, textH - navPx - 8, "second", content.choices);
}

function layoutFacing(c: Ctx): BookPageLayout {
  const { box, aspect, dir, content } = c;
  const W = box.width;
  const H = box.height;
  const m = Math.round(clamp(Math.min(W, H) * 0.04, 16, 48));
  const availW = W - 2 * m;
  const availH = H - 2 * m;
  let best: BookPageLayout | null = null;
  // Fix round 2: the decision page is laid out exactly like every other page
  // (same art page, column and type rule — its cards never size the page);
  // its cards are planned into the text box afterwards.
  // a sideways phone may widen its text page past the page's height
  const geometry = (t: number) => {
    let P = availH;
    let pm = Math.round(clamp(P * 0.016, 8, 16));
    const widthAt = (p: number, margin: number) => (p - 2 * margin) * aspect + 2 * margin + t * p;
    if (widthAt(P, pm) > availW) {
      P = (availW + 2 * pm * aspect - 2 * pm) / (aspect + t);
      pm = Math.round(clamp(P * 0.016, 8, 16));
      P = (availW + 2 * pm * aspect - 2 * pm) / (aspect + t);
    }
    P = Math.floor(P);
    const plateH = P - 2 * pm;
    const plateW = Math.round(plateH * aspect);
    const artPageW = plateW + 2 * pm;
    return { P, pm, plateH, plateW, artPageW, textW: Math.floor(Math.min(t * P, availW - artPageW)) };
  };
  // wave 7: only the widths that really widen the text page (a short book's
  // page is held by the art page beside it until the plate yields)
  const allWidths = (c.sideways ? [0.66, 0.74, 0.82, 0.9, 1.0, 1.15, 1.3] : [0.66, 0.74, 0.82, 0.9, 1.0])
    .filter((t, i, all) => i === 0 || geometry(t).textW > geometry(all[i - 1]).textW);
  // the reader measured the words taller than the estimate; start wider
  const skip = clamp(Math.round(c.widen), 0, allWidths.length - 1);
  // Wave 11 (landscape tablets): a repair page keeps ONE text-page width — the
  // widest any of its states needs — so the picture beside it never changes
  // size when a piece is sewn on (the phones' wave-9 `repairStates` rule). Its
  // width is not widened again by a measurement (`widenRoom` 0): a state whose
  // real words run taller steps its type down instead.
  const siblings = content.choices ? [] : content.repairStates ?? [];
  const held = siblings.length ? Math.max(skip, ...siblings.map((s) => layoutFacing({ ...c, content: { ...s, repairStates: undefined } }).widthStep ?? skip)) : -1;
  const widths = held >= 0 ? [allWidths[held]] : allWidths.slice(skip);
  for (const floor of c.floors) {
    for (const t of widths) {
      const { P, pm, plateH, plateW, artPageW, textW } = geometry(t);
      const padI = Math.round(clamp(textW * 0.09, 24, 56));
      const padB = Math.round(clamp(P * 0.065, 24, 60));
      const navPx = 96;
      const promptPx = content.prompt ? 72 : 0;
      const titlePx = Math.round(clamp(P * 0.062, 34, 60));
      const textBoxW = textW - 2 * padI;
      const fixed = navPx + promptPx + titleHeight(content.title ?? 0, textBoxW, titlePx);
      const maxType = Math.round(clamp(P * 0.044, c.tokenPx, 40));
      const typePx = fitType(c, textBoxW, () => P - 2 * padB - fixed, maxType, floor);
      const fits = typePx > 0;
      const wordsH = estimateTextHeight(content.paras, textBoxW, fits ? typePx : floor, c.lineHeight);
      const plan = decisionPlan(content, textBoxW, P - 2 * padB, navPx, wordsH, Math.max(110, Math.round(plateH * 0.18)), true, { w: textW, h: P });
      const bookW = artPageW + textW;
      const bx = Math.round((W - bookW) / 2);
      const by = Math.round((H - P) / 2);
      const artPage: Rect = dir === "ltr" ? { x: bx, y: by, w: artPageW, h: P } : { x: bx + textW, y: by, w: artPageW, h: P };
      const textPage: Rect = dir === "ltr" ? { x: bx + artPageW, y: by, w: textW, h: P } : { x: bx, y: by, w: textW, h: P };
      const art: Rect = { x: artPage.x + pm, y: artPage.y + pm, w: plateW, h: plateH };
      const text: Rect = { x: textPage.x + padI, y: textPage.y + padB, w: textBoxW, h: P - 2 * padB };
      const anchor = anchorFor(c, c.slot);
      const hero = heroRect(c.slot, art, art, anchor);
      best = {
        mode: "wide",
        pageType: "facing",
        dir,
        book: { x: bx, y: by, w: bookW, h: P },
        artPage,
        art,
        plate: art,
        crop: { x0: 0, x1: 1 },
        textPage,
        text,
        pad: { inline: padI, block: padB },
        typePx: fits ? typePx : floor,
        lineHeight: c.lineHeight,
        titlePx,
        navPx,
        cardsPx: plan ? plansHeight(plan) : 0,
        cardW: plan?.cardW ?? 0,
        cardPicH: plan?.picH ?? 0,
        sheetOverlap: 0,
        choicePlan: plan,
        hero,
        heroBody: bodyRect(c.slot, art, anchor),
        shadow: shadowFor(c.slot, art, hero, anchor),
        spine: dir === "ltr" ? "left" : "right",
        fits,
        widthStep: allWidths.indexOf(t),
        widenRoom: held >= 0 ? 0 : allWidths.length - 1 - allWidths.indexOf(t),
      };
      if (fits) return best;
    }
  }
  return best!;
}

/** A short, sideways book keeps two paper pages, but the whole illustration
 *  sits within a narrower art page. This gives the words real horizontal
 *  room instead of squeezing them below the reading floor. Choice cards
 *  retain their separate, existing full-book layout. */
function layoutSideways(c: Ctx): BookPageLayout {
  const { box, content, dir } = c;
  const margin = 8;
  const book: Rect = { x: margin, y: margin, w: box.width - 2 * margin, h: box.height - 2 * margin };
  const artPageW = Math.floor(book.w * 0.43);
  const textPageW = book.w - artPageW;
  const artPage: Rect = { x: dir === "ltr" ? book.x : book.x + textPageW, y: book.y, w: artPageW, h: book.h };
  const textPage: Rect = { x: dir === "ltr" ? book.x + artPageW : book.x, y: book.y, w: textPageW, h: book.h };
  const artH = Math.min(artPage.h - 16, (artPage.w - 16) / c.aspect);
  const art: Rect = { x: artPage.x + (artPage.w - artH * c.aspect) / 2, y: artPage.y + (artPage.h - artH) / 2, w: artH * c.aspect, h: artH };
  const pad = { inline: 16, block: 12 };
  const text: Rect = { x: textPage.x + pad.inline, y: textPage.y + pad.block, w: textPage.w - 2 * pad.inline, h: textPage.h - 2 * pad.block };
  // 56px action + 10px gap. The compact ending has one action row, the
  // 48px grown-up toggle and two 12px gaps.
  const navPx = content.ending ? 56 + 48 + 24 : 56 + 10;
  const promptPx = content.prompt ? 56 + 10 : 0;
  const titlePx = 32;
  const fixed = navPx + promptPx + titleHeight(content.title ?? 0, text.w, titlePx) + 8;
  const typePx = fitType(c, text.w, () => text.h - fixed, Math.ceil(c.tokenPx), 18);
  const anchor = anchorFor(c, c.slot);
  const hero = heroRect(c.slot, art, art, anchor);
  const wordsH = estimateTextHeight(content.paras, text.w, typePx || 18, c.lineHeight);
  const choicePlan = decisionPlan(content, text.w, text.h, navPx, wordsH, 110, false);
  return {
    mode: "wide", pageType: "facing", dir, book, artPage, art, plate: art,
    crop: { x0: 0, x1: 1 }, textPage, text, pad,
    typePx: typePx || 18, lineHeight: c.lineHeight, titlePx, navPx,
    compactNav: true,
    cardsPx: choicePlan ? plansHeight(choicePlan) : 0,
    cardW: choicePlan?.cardW ?? 0, cardPicH: choicePlan?.picH ?? 0,
    sheetOverlap: 0, choicePlan, hero,
    heroBody: bodyRect(c.slot, art, anchor), shadow: shadowFor(c.slot, art, hero, anchor),
    spine: dir === "ltr" ? "left" : "right", fits: typePx > 0,
  };
}

/** The height a choice plan takes. */
export function plansHeight(plan: ChoicePlan): number {
  if (plan.arrangement === "threeDown") return 3 * plan.cardH + 2 * plan.gap;
  if (plan.arrangement === "grid21") return 2 * plan.cardH + plan.gap;
  return plan.cardH;
}

/** Area of the intersection of two rects (0 when they only touch). */
export function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** The whole plate, large, in a paper frame (spread and cover). `reserveB`
 *  keeps room under the plate (the cover's Open toy). */
function framedPlate(c: Ctx, reserveB = 0): { artPage: Rect; art: Rect } {
  const W = c.box.width;
  const H = c.box.height;
  const m = Math.round(clamp(Math.min(W, H) * 0.04, 16, 48));
  const pm = 12;
  const availW = W - 2 * m;
  const availH = H - 2 * m - reserveB;
  const plateH = Math.floor(Math.min(availH - 2 * pm, (availW - 2 * pm) / c.aspect));
  const plateW = Math.round(plateH * c.aspect);
  const top = Math.round((H - reserveB - plateH) / 2) - pm;
  const artPage: Rect = { x: Math.round((W - plateW) / 2) - pm, y: Math.max(m, top), w: plateW + 2 * pm, h: plateH + 2 * pm };
  return { artPage, art: { x: artPage.x + pm, y: artPage.y + pm, w: plateW, h: plateH } };
}

function rectOnPlate(r: readonly [number, number, number, number], art: Rect): Rect {
  return { x: art.x + r[0] * art.w, y: art.y + r[1] * art.h, w: (r[2] - r[0]) * art.w, h: (r[3] - r[1]) * art.h };
}

/** A spread is honoured only when the words AND the page controls fit inside
 *  the plate's authored calm rect (fix round 1 ruling 1); else null → facing. */
function layoutSpread(c: Ctx): BookPageLayout | null {
  const r = c.page.textRect;
  if (!r) return null;
  const { artPage, art } = framedPlate(c);
  const zone = rectOnPlate(r, art);
  const pad = Math.round(clamp(zone.w * 0.05, 12, 28));
  const textW = zone.w - 2 * pad;
  const navPx = 92;
  if (c.content.choices || c.content.prompt || textW < 240) return null;
  const maxType = Math.round(clamp(art.h * 0.042, c.tokenPx, 38));
  const typePx = fitType(c, textW, () => zone.h - 2 * pad - navPx, maxType, c.floors[0]);
  if (!typePx) return null;
  const anchor = anchorFor(c, c.slot);
  const hero = heroRect(c.slot, art, art, anchor);
  const body = bodyRect(c.slot, art, anchor);
  if (body && overlapArea(zone, body) > 0) return null;
  return {
    mode: "wide",
    pageType: "spread",
    dir: c.dir,
    book: artPage,
    artPage,
    art,
    plate: art,
    crop: { x0: 0, x1: 1 },
    textPage: zone,
    text: { x: zone.x + pad, y: zone.y + pad, w: textW, h: zone.h - 2 * pad },
    pad: { inline: pad, block: pad },
    typePx,
    lineHeight: c.lineHeight,
    titlePx: 0,
    navPx,
    cardsPx: 0,
    cardW: 0,
    cardPicH: 0,
    sheetOverlap: 0,
    choicePlan: null,
    hero,
    heroBody: body,
    shadow: shadowFor(c.slot, art, hero, anchor),
    spine: c.dir === "ltr" ? "left" : "right",
    fits: true,
  };
}

/** The cover as the book's front (fix round 2, ruling 4): the whole plate as
 *  large as the inside pages' book (no row reserved under it); the title, the
 *  name line and the cover line set in the plate's calm band (the cover line
 *  >= 26 px at 1920); ONE Open toy over the plate's lower margin, on the side
 *  away from the hero. A short sideways front falls back to a facing title
 *  page when its words or Open toy cannot fit without covering the hero.
 *  Desktop fronts keep their existing composition.
 *  `content.paras` = [cover line, name line]. */
function layoutCover(c: Ctx): BookPageLayout | null {
  const r = c.page.textRect;
  if (!r) return null;
  const { artPage, art } = framedPlate(c, 0);
  const zone = rectOnPlate(r, art);
  const pad = Math.round(clamp(zone.h * 0.08, 8, 20));
  const w = zone.w - 2 * pad;
  const [lineChars = 0, nameChars = 0] = c.content.paras;
  const titleChars = c.content.title ?? 0;
  const linePx = Math.round(clamp(art.h * 0.029, 18, 32));
  const fitsAt = (titlePx: number) => {
    const namePx = Math.max(20, Math.round(titlePx * 0.5));
    const hTitle = Math.ceil(titleChars / Math.max(1, Math.floor(w / (titlePx * 0.56)))) * titlePx * 1.08;
    const hName = nameChars ? Math.ceil(nameChars / Math.max(1, Math.floor(w / (namePx * 0.56)))) * namePx * 1.25 : 0;
    const hLine = estimateTextHeight([lineChars], w, linePx, 1.35);
    return hTitle + hName + hLine + 2 * pad <= zone.h;
  };
  let titlePx = Math.round(clamp(art.h * 0.085, 40, 84));
  while (titlePx > 26 && !fitsAt(titlePx)) titlePx -= 2;
  const anchor = anchorFor(c, c.slot);
  const hero = heroRect(c.slot, art, art, anchor);
  const body = bodyRect(c.slot, art, anchor);
  // the Open toy: over the lower margin, away from the hero
  const openW = Math.round(clamp(art.w * 0.26, 260, 380));
  const openH = 88;
  const inset = Math.round(clamp(art.w * 0.025, 16, 36));
  const heroCx = body ? body.x + body.w / 2 : art.x + art.w / 2;
  const sides = heroCx < art.x + art.w / 2 ? ["end", "middle", "start"] : ["start", "middle", "end"];
  let openRect: Rect | undefined;
  for (const side of sides) {
    const x = side === "end" ? art.x + art.w - inset - openW : side === "start" ? art.x + inset : art.x + (art.w - openW) / 2;
    const cand: Rect = { x: Math.round(x), y: Math.round(art.y + art.h - inset - openH), w: openW, h: openH };
    if (!body || overlapArea(cand, body) === 0) {
      openRect = cand;
      break;
    }
  }
  if (c.sideways && (!fitsAt(titlePx) || !openRect || (hero && overlapArea(openRect, hero) > 0))) return null;
  openRect ??= { x: Math.round(art.x + (art.w - openW) / 2), y: art.y + art.h - inset - openH, w: openW, h: openH };
  return {
    mode: "wide",
    pageType: "cover",
    dir: c.dir,
    book: artPage,
    artPage,
    art,
    plate: art,
    crop: { x0: 0, x1: 1 },
    textPage: zone,
    text: { x: zone.x + pad, y: zone.y + pad, w, h: zone.h - 2 * pad },
    pad: { inline: pad, block: pad },
    typePx: linePx,
    lineHeight: 1.35,
    titlePx,
    navPx: 0,
    cardsPx: 0,
    cardW: 0,
    cardPicH: 0,
    sheetOverlap: 0,
    choicePlan: null,
    openRect,
    hero,
    heroBody: body,
    shadow: shadowFor(c.slot, art, hero, anchor),
    spine: c.dir === "ltr" ? "left" : "right",
    fits: fitsAt(titlePx),
  };
}

/** The stacked art window is never narrower than this (fix round 1). */
export const STACKED_ART_MIN_W = 300;

/** Wave 6 (short phones, 375x667 / 390x664): rather than let the sheet
 *  scroll, the picture first gives height down to `soft` (three quarters of
 *  the 3:4 window) while the type stays readable, then down to `hard`: the
 *  height at which the 300 px wide window shows the whole plate. Its width
 *  never drops under the 300 px floor, so the window only shows more of the
 *  plate; it is never stretched and never letterboxed. */
export function stackedArtFloors(box: Box, plate: LayoutPlate = MASTER): { minW: number; floor: number; soft: number; hard: number } {
  const colW = Math.min(box.width, 640);
  const minW = Math.min(STACKED_ART_MIN_W, box.width - 16);
  const floor = Math.min(colW / PHONE_WINDOW, Math.ceil(minW / PHONE_WINDOW));
  const hard = Math.min(floor, Math.ceil(minW / (plate.width / plate.height)));
  return { minW, floor, soft: Math.max(hard, Math.round(floor * 0.75)), hard };
}

function layoutStacked(c: Ctx, artGive = 0): BookPageLayout {
  const { box, aspect, dir, content, page } = c;
  const W = box.width;
  const H = box.height;
  const colW = Math.min(W, 640);
  const colX = Math.round((W - colW) / 2);
  const padI = 20;
  let padB = 16;
  // The real 80px Next toy plus the sheet's 10px gap. Endings have two
  // 56px action rows, an 8px row gap, the 48px toggle and two 12px gaps.
  const actions = Math.max(1, content.actions ?? 2);
  let navPx = content.ending ? actions * 56 + (actions - 1) * 8 + 48 + 24 : 80 + SHEET_GAP;
  if (content.ending) padB = 12;
  const textW = colW - 2 * padI;
  // the decision page's cards replace the words in a second state: the sheet is
  // sized by the words, never by the cards (they never ride over the hero)
  const cardsPx = 0;
  const promptPx = content.prompt ? 56 : 0;
  const titlePx = Math.round(clamp(W * 0.085, 30, 40));
  let fixed = navPx + (cardsPx ? cardsPx + 12 : 0) + promptPx + titleHeight(content.title ?? 0, textW, titlePx) + 2 * padB;
  const maxArtH = colW / PHONE_WINDOW;
  const floorArtH = Math.min(maxArtH, Math.ceil(Math.min(STACKED_ART_MIN_W, W - 16) / PHONE_WINDOW));
  // p10's longer English echo used to force 17 px words beneath the 300 px
  // picture. Only a dense, plain reading page borrows from the footer and
  // paper margins: 56 px toys plus the sheet's 10 px gap still give generous
  // tap targets. Use this only when the full words plus a real-font buffer
  // fit: shorter Safari/SE screens take the short-phone picture below.
  // Covers, choices and pending repairs retain their layout.
  const compactFontBuffer = 8;
  const compactNavPx = 56 + SHEET_GAP;
  const wordsAtFloor = estimateTextHeight(content.paras, textW, 18, c.lineHeight);
  const compactNav = !content.title && !content.choices && !content.prompt
    && H - fixed - wordsAtFloor - compactFontBuffer < floorArtH
    && H - floorArtH - 2 * 8 - compactNavPx >= wordsAtFloor + compactFontBuffer;
  if (compactNav) {
    padB = 8;
    navPx = compactNavPx;
    fixed = navPx + 2 * padB;
  }
  // Prefer a generous picture (>= 52 % of the height): take the largest type
  // that leaves it; else the largest that leaves the floor; else the floor.
  const maxType = W <= 480 ? 22 : 24;
  const targetArtH = Math.min(maxArtH, Math.max(H * 0.52, floorArtH));
  const artAt = (type: number) => Math.min(maxArtH, H - (fixed + estimateTextHeight(content.paras, textW, type, c.lineHeight) + compactFontBuffer));
  const floorType = Math.ceil(c.tokenPx);
  const types: number[] = [];
  for (let type = Math.max(maxType, floorType); type >= floorType; type--) types.push(type);
  // under the floor, a non-decision page may set its words at 18 px rather
  // than shrink the picture under 300 px
  const lowTypes = [floorType - 1, 18].filter((t) => t >= 18 && t < floorType);
  // The words fit beside the 300 px wide 3:4 window (the usual case).
  const atFloor = types.find((t) => artAt(t) >= targetArtH) ?? types.find((t) => artAt(t) >= floorArtH) ?? lowTypes.find((t) => artAt(t) >= floorArtH);
  // Wave 6: a short phone. The 400 px window left the last words, the arrows
  // or THE END's buttons under the fold. The picture gives height instead:
  // first the largest readable type with the window at >= `soft`, else 18 px
  // with the window at >= `hard`. Only when even that fails does the sheet
  // scroll (the reader's DOM safety net).
  const floors = stackedArtFloors(box, c.plate);
  const readable = [...types, ...lowTypes];
  const smallest = readable[readable.length - 1] ?? floorType;
  const shortType = atFloor !== undefined ? undefined
    : readable.find((t) => artAt(t) >= floors.soft) ?? (artAt(smallest) >= floors.hard ? smallest : undefined);
  const typePx = atFloor ?? shortType ?? lowTypes[lowTypes.length - 1] ?? floorType;
  const natural = artAt(typePx);
  // A compact page gives the spare pixels to real glyph wrapping, rather
  // than growing its picture and reclaiming the font buffer as artwork.
  const shortFloor = shortType !== undefined ? floors.hard : floorArtH;
  const ownArtH = compactNav ? floorArtH : Math.floor(Math.max(natural, shortFloor));
  // Wave 9: a repair page keeps ONE picture through its states — the height
  // the tightest state can hold (each sibling laid out on its own, no give).
  // The window's width and place follow from its height, so sewing a flower
  // on never moves or resizes the picture. Decision pages have no repair.
  const siblings = content.choices ? [] : content.repairStates ?? [];
  const fitArtH = Math.min(ownArtH, ...siblings.map((s) => layoutStacked({ ...c, content: { ...s, repairStates: undefined } }).art.h));
  // The reader measured the real page taller than this estimate: the picture
  // gives those pixels too, never under the short floor.
  const giveFloor = Math.min(fitArtH, floors.hard);
  const wordsArtH = Math.max(giveFloor, fitArtH - Math.max(0, Math.round(artGive)));
  // The cards state: keep the words' window when the cards fit under it at a
  // size a child can read; else step the window down (to none at all) until
  // they do. The cards never ride over the art.
  const cardsIn = (a: number) => (content.choices ? planChoices(textW, H - a - 2 * padB - navPx - SHEET_GAP - 4, "second", content.choices, { minAcrossPic: PHONE_ACROSS_PIC_MIN }) : null);
  let artH = wordsArtH;
  let choosingPlan: ChoicePlan | null = null;
  if (content.choices && content.choosing) {
    const steps = [wordsArtH, ...[0.4, 0.32, 0.24, 0.16].map((f) => Math.min(wordsArtH, Math.floor(H * f))), 0];
    for (const a of steps) {
      const p = cardsIn(a);
      if (p && p.picH >= PHONE_CARD_PIC_MIN) { artH = a; choosingPlan = p; break; }
      if (a === 0) { artH = 0; choosingPlan = p; }
    }
  }
  const sheetOverlap = 0;
  const short = !choosingPlan && artH < floorArtH && artH > 0;
  // estimated: the words and controls fit beside a picture this tall
  const fits = natural >= (short ? artH : floorArtH) - 0.5;
  // a short window keeps the 300 px width (never wider than the plate at this height)
  // The chosen design is drawn on the plate. Use the full column available
  // above the cards to keep its outer pieces in view, as on upright tablets.
  // Compute this before a selection so the scene stays still between previews.
  const preview = !!choosingPlan && artH > 0 && !!page.overlays?.some((o) => o.forChoices?.length);
  const artW = preview ? Math.floor(Math.min(colW, artH * aspect))
    : short ? Math.floor(Math.min(colW, artH * aspect, Math.max(artH * PHONE_WINDOW, floors.minW))) : Math.floor(artH * PHONE_WINDOW);
  const art: Rect = { x: Math.round((W - artW) / 2), y: 0, w: artW, h: artH };
  const plateDisplayW = artH * aspect;
  const win = short || preview ? widenWindow(phoneWindow(page, c.slot, c.plate, c.anchorOf), artW / plateDisplayW) : phoneWindow(page, c.slot, c.plate, c.anchorOf);
  // wave 8: no companion sprite (Gobgob on Festival p1/p4/p5) cut at the picture's edge
  const crop = wholeCastWindow(win, page, c.slot, aspect, c.anchorOf);
  const plate: Rect = { x: art.x - crop.x0 * plateDisplayW, y: 0, w: plateDisplayW, h: artH };
  const sheetY = artH - sheetOverlap;
  const textPage: Rect = { x: colX, y: sheetY, w: colW, h: Math.max(0, H - sheetY) };
  const text: Rect = { x: colX + padI, y: sheetY + padB, w: textW, h: Math.max(0, H - sheetY - 2 * padB) };
  const plan = choosingPlan ?? (content.choices ? cardsIn(artH) ?? decisionPlan(content, textW, text.h, navPx, 0, 0, false) : null);
  const anchor = anchorFor(c, c.slot);
  const hero = heroRect(c.slot, plate, art, anchor);
  return {
    mode: "stacked",
    // a phone shows every page (the cover too) as picture-over-sheet
    pageType: "facing",
    dir,
    book: { x: colX, y: 0, w: colW, h: H },
    artPage: art,
    art,
    plate,
    crop,
    textPage,
    text,
    pad: { inline: padI, block: padB },
    typePx,
    lineHeight: c.lineHeight,
    titlePx,
    navPx,
    compactNav,
    short,
    artGiveRoom: choosingPlan || content.choosing ? 0 : Math.max(0, artH - giveFloor),
    cardsPx,
    cardW: plan?.cardW ?? 0,
    cardPicH: plan?.picH ?? 0,
    sheetOverlap,
    choicePlan: plan,
    hero,
    heroBody: bodyRect(c.slot, plate, anchor),
    shadow: shadowFor(c.slot, plate, hero, anchor),
    spine: dir === "ltr" ? "left" : "right",
    fits,
  };
}

/** The 3:4 window widened to `wf` (plate fractions) about its own centre:
 *  it still holds everything the 3:4 window held. */
function widenWindow(w: { x0: number; x1: number }, wf: number): { x0: number; x1: number } {
  const f = Math.min(1, wf);
  if (f <= w.x1 - w.x0) return w;
  const x0 = clamp((w.x0 + w.x1) / 2 - f / 2, 0, 1 - f);
  return { x0, x1: x0 + f };
}

/** An upright tablet (768x1024, 820x1180, ...): portrait and wide enough
 *  that the phone's 3:4 window would crop the cast and float in empty
 *  margins. Phones are under 500 px wide. */
export function isUprightTablet(box: Box): boolean {
  return box.width >= 700 && box.height > box.width;
}

/** Every companion sprite drawn on the page (cast cut-outs, felt props; in
 *  every repair and art state), as plate-width spans — overlayRect's rule. */
function overlaySpans(page: Page, plateAspect: number): [number, number][] {
  return (page.overlays ?? []).map((o) => {
    const w = (o.scale * (o.aspect ?? 1)) / plateAspect;
    const fx = o.anchor === "center" ? 0.5 : o.footX ?? 0.5;
    return [o.x - fx * w, o.x + (1 - fx) * w];
  });
}

/** Wave 8 (phones): the stacked window moved only as far as needed so that no
 *  companion sprite is cut at the picture's edge — each one is whole in the
 *  window (preferred: the sprites it already showed stay, now whole) or, when
 *  that cannot be, wholly outside it. A sprite wider than the window (an
 *  effect such as a dust cloud) is not cast and cannot be whole; it is ignored. Everything the window held whole (the
 *  hero, the after-repair hero, the repair items) stays inside; the window
 *  keeps its width, so the picture is never stretched and its size (the
 *  page's fit) does not change. The sprites of every repair and art state
 *  count, so sewing a flower on never moves the picture. */
export function wholeCastWindow(win: { x0: number; x1: number }, page: Page, slot: Slot | null | undefined, plateAspect: number, anchorOf?: AnchorOf): { x0: number; x1: number } {
  const f = win.x1 - win.x0;
  const eps = 1e-4;
  // a sprite wider than the window (Five Smooth Stones' dust cloud) can never be whole in it
  const sprites = overlaySpans(page, plateAspect).filter(([lo, hi]) => hi - lo <= f - eps);
  if (f >= 1 - 1e-9 || !sprites.length) return win;
  const inside = ([lo, hi]: [number, number], x0: number) => lo >= x0 - eps && hi <= x0 + f + eps;
  const outside = ([lo, hi]: [number, number], x0: number) => hi <= x0 + eps || lo >= x0 + f - eps;
  const cut = (x0: number) => sprites.some((s) => !inside(s, x0) && !outside(s, x0));
  if (!cut(win.x0)) return win;
  const held = requiredIntervals(page, slot, plateAspect, anchorOf).filter((r) => inside(r, win.x0));
  const shown = sprites.filter((s) => !outside(s, win.x0));
  const m = CROP_MARGIN;
  const cands = sprites.flatMap(([lo, hi]) => [lo - m, lo, hi + m - f, hi - f, hi, hi + m, lo - f, lo - m - f])
    .filter((x0) => x0 >= -eps && x0 <= 1 - f + eps && !cut(x0) && held.every((r) => inside(r, x0)))
    .map((x0) => clamp(x0, 0, 1 - f))
    .sort((a, b) => Math.abs(a - win.x0) - Math.abs(b - win.x0));
  const x0 = cands.find((x) => shown.every((s) => inside(s, x))) ?? cands[0];
  return x0 === undefined ? win : { x0, x1: x0 + f };
}

/** Wave 7 (tablet): the span of the plate (fractions) the window must hold
 *  whole — the phone window's hero, after-repair hero and repair items, and
 *  every companion sprite drawn on the page. */
function tabletCast(page: Page, slot: Slot | null | undefined, plateAspect: number, anchorOf?: AnchorOf): { lo: number; hi: number } {
  const spans = [...requiredIntervals(page, slot, plateAspect, anchorOf), ...overlaySpans(page, plateAspect)];
  if (!spans.length) return { lo: 0.5, hi: 0.5 };
  return { lo: clamp(Math.min(...spans.map((s) => s[0])) - CROP_MARGIN, 0, 1), hi: clamp(Math.max(...spans.map((s) => s[1])) + CROP_MARGIN, 0, 1) };
}

/** The phone window widened to `wf` (plate fractions), then moved only as far
 *  as needed to hold the whole cast. */
function tabletWindow(w: { x0: number; x1: number }, cast: { lo: number; hi: number }, wf: number): { x0: number; x1: number } {
  const f = Math.min(1, wf);
  let x0 = clamp((w.x0 + w.x1) / 2 - f / 2, 0, 1 - f);
  if (cast.hi > x0 + f) x0 = cast.hi - f;
  if (cast.lo < x0) x0 = cast.lo;
  x0 = clamp(x0, 0, 1 - f);
  return { x0, x1: x0 + f };
}

/** Wave 7 (tablet): the stacked page as a framed book page. The picture takes
 *  the column's width and is as tall as the words allow — from the whole plate
 *  (3:2) up to a square window centred like the phone's (it holds the hero,
 *  the after-repair hero and every repair item), never stretched and never
 *  letterboxed. A page whose words need more room shows the whole plate
 *  smaller, centred. The paper sheet below keeps a margin on every side. */
function layoutStackedTablet(c: Ctx, artGive = 0): BookPageLayout {
  const { box, aspect, dir, content, page } = c;
  const W = box.width;
  const H = box.height;
  const m = Math.round(clamp(W * 0.04, 24, 40));
  const gap = 16;
  const colW = Math.min(W - 2 * m, 760);
  const colX = Math.round((W - colW) / 2);
  const padI = 32;
  const padB = content.ending ? 20 : 24;
  const actions = Math.max(1, content.actions ?? 2);
  // the compact END (56 px actions in a column) or the 80 px Next toy + the sheet's gap
  const navPx = content.ending ? actions * 56 + (actions - 1) * 8 + 48 + 24 : 80 + SHEET_GAP;
  const textW = colW - 2 * padI;
  const promptPx = content.prompt ? 56 : 0;
  const titlePx = 40;
  const buffer = 8;
  const fixed = navPx + promptPx + titleHeight(content.title ?? 0, textW, titlePx) + 2 * padB + buffer;
  const room = H - 2 * m - gap; // art + sheet
  const fullH = colW / aspect; // the whole plate at the column's width
  // the tallest window: square, and never so narrow that it cuts the cast
  // (the hero, a repair item or a companion sprite) at its edge
  const cast = tabletCast(page, c.slot, aspect, c.anchorOf);
  const squareH = Math.max(fullH, Math.min(colW, colW / (Math.max(cast.hi - cast.lo, 1e-3) * aspect)));
  const minH = Math.min(fullH, Math.max(160, Math.round(room * 0.3))); // a dense page's smallest whole plate
  const words = (type: number) => estimateTextHeight(content.paras, textW, type, c.lineHeight);
  const floorType = Math.ceil(c.tokenPx);
  const maxType = Math.max(floorType, Math.round(clamp(W * 0.034, 24, 30)));
  let typePx = 0;
  for (let t = maxType; t >= floorType && !typePx; t--) if (room - fixed - words(t) >= fullH) typePx = t;
  for (let t = floorType; t >= 18 && !typePx; t--) if (room - fixed - words(t) >= minH) typePx = t;
  const fits = typePx > 0;
  typePx ||= 18;
  const natural = Math.floor(room - fixed - words(typePx));
  // wave 9: a repair page keeps one picture through its states (see layoutStacked)
  const siblings = content.choices ? [] : content.repairStates ?? [];
  let artH = Math.min(clamp(natural, minH, squareH), ...siblings.map((s) => layoutStackedTablet({ ...c, content: { ...s, repairStates: undefined } }).art.h));
  // the reader measured the real sheet taller: the picture gives (never under minH)
  artH = Math.max(minH, artH - Math.max(0, Math.round(artGive)));
  // the decision page's cards: the picture yields to the whole plate (or less)
  // until three cards a child can see and tap fit the sheet
  const cardsIn = (a: number) => (content.choices ? planChoices(textW, room - a - 2 * padB - navPx - buffer, "second", content.choices, { minAcrossPic: PHONE_ACROSS_PIC_MIN }) : null);
  let choosingPlan: ChoicePlan | null = null;
  if (content.choices && content.choosing) {
    for (const a of [Math.min(artH, fullH), ...[0.8, 0.6, 0.4].map((f) => Math.min(artH, fullH) * f), 0]) {
      const p = cardsIn(a);
      if ((p && p.picH >= PHONE_CARD_PIC_MIN) || a === 0) { artH = Math.floor(a); choosingPlan = p; break; }
    }
  }
  const artW = Math.floor(Math.min(colW, artH * aspect));
  const art: Rect = { x: Math.round((W - artW) / 2), y: m, w: artW, h: artH };
  const plateDisplayW = artH * aspect;
  const crop = artW >= plateDisplayW - 0.5 ? { x0: 0, x1: 1 } : tabletWindow(phoneWindow(page, c.slot, c.plate, c.anchorOf), cast, artW / plateDisplayW);
  const plate: Rect = { x: art.x - crop.x0 * plateDisplayW, y: m, w: plateDisplayW, h: artH };
  const sheetY = artH > 0 ? m + artH + gap : m;
  const textPage: Rect = { x: colX, y: sheetY, w: colW, h: Math.max(0, H - m - sheetY) };
  const text: Rect = { x: colX + padI, y: sheetY + padB, w: textW, h: Math.max(0, textPage.h - 2 * padB) };
  const plan = choosingPlan ?? (content.choices ? cardsIn(artH) ?? decisionPlan(content, textW, text.h, navPx, 0, 0, false) : null);
  const anchor = anchorFor(c, c.slot);
  const hero = artH > 0 ? heroRect(c.slot, plate, art, anchor) : null;
  return {
    mode: "stacked",
    pageType: "facing",
    dir,
    book: { x: colX, y: m, w: colW, h: H - 2 * m },
    artPage: art,
    art,
    plate,
    crop,
    textPage,
    text,
    pad: { inline: padI, block: padB },
    typePx,
    lineHeight: c.lineHeight,
    titlePx,
    navPx,
    tablet: true,
    artGiveRoom: choosingPlan || content.choosing ? 0 : Math.max(0, artH - minH),
    cardsPx: 0,
    cardW: plan?.cardW ?? 0,
    cardPicH: plan?.picH ?? 0,
    sheetOverlap: 0,
    choicePlan: plan,
    hero,
    heroBody: artH > 0 ? bodyRect(c.slot, plate, anchor) : null,
    shadow: hero ? shadowFor(c.slot, plate, hero, anchor) : null,
    spine: dir === "ltr" ? "left" : "right",
    fits,
  };
}

/** A phone held sideways: landscape, under the open-book width, and wide
 *  enough for two pages (an iPhone SE sideways is 667 x 375). */
export function isSidewaysPhone(box: Box): boolean {
  return box.width < SPREAD_MIN_WIDTH && box.width >= 560 && box.width >= box.height * 1.25;
}

/** The sideways cards state's padding: the stage is ~334 px tall. */
const SIDEWAYS_PAD = 12;

/** The sideways cards state: the open book's whole rect is the text page and
 *  the picture steps aside (a zero rect), so the three cards can sit large. */
function sidewaysCards(f: BookPageLayout, n: number): BookPageLayout {
  // a row of three under a short stage: a 120 px label still holds two lines
  const plan = planChoices(f.book.w - 2 * SIDEWAYS_PAD, f.book.h - 2 * SIDEWAYS_PAD - SECOND_NAV - 4, "second", n, { minAcrossPic: 120 });
  const none: Rect = { x: f.book.x, y: f.book.y, w: 0, h: 0 };
  return {
    ...f,
    artPage: none,
    art: none,
    plate: none,
    textPage: f.book,
    text: { x: f.book.x + SIDEWAYS_PAD, y: f.book.y + SIDEWAYS_PAD, w: f.book.w - 2 * SIDEWAYS_PAD, h: f.book.h - 2 * SIDEWAYS_PAD },
    hero: null,
    heroBody: null,
    shadow: null,
    cardsPx: plan ? plansHeight(plan) : 0,
    cardW: plan?.cardW ?? 0,
    cardPicH: plan?.picH ?? 0,
    choicePlan: plan ? { ...plan, pad: { inline: SIDEWAYS_PAD, block: SIDEWAYS_PAD } } : f.choicePlan,
  };
}

export function computeBookPageLayout(page: Page, box: Box, lang: BookLang, opts: LayoutOpts = {}): BookPageLayout {
  const plate = opts.plate ?? MASTER;
  const tokenPx = kidBookTokenPx(box.width);
  const c: Ctx = {
    page,
    box: { width: Math.max(1, box.width), height: Math.max(1, box.height) },
    plate,
    aspect: plate.width / plate.height,
    slot: opts.slot === undefined ? page.hero : opts.slot,
    boxAspect: opts.heroBoxAspect ?? 1,
    anchorOf: opts.anchorOf,
    content: opts.content ?? { paras: [page.text.en.length] },
    lineHeight: lang === "he" ? 1.6 : 1.5,
    dir: lang === "he" ? "rtl" : "ltr",
    tokenPx,
    // The type floor is the --kid-t-book token; a dense page may step down
    // at most 4 px (never below 20) before the words are declared not to fit.
    floors: [Math.ceil(tokenPx), Math.max(20, Math.ceil(tokenPx) - 4)],
    cover: !!opts.cover,
    sideways: isSidewaysPhone(box),
    widen: opts.widen ?? 0,
  };
  if (c.sideways && c.content.choices && c.content.choosing) return sidewaysCards(layoutFacing(c), c.content.choices);
  if (c.sideways && !c.cover) return layoutSideways(c);
  if ((c.box.width >= SPREAD_MIN_WIDTH && c.box.width >= c.box.height) || c.sideways) {
    if (c.cover) {
      const cover = layoutCover(c);
      if (cover) return cover;
      // Only an attempted front cover needs this short-screen fallback.
      // Plan covers without a calm band retain their existing title page.
      if (c.sideways && c.page.textRect) return layoutSideways(c);
    } else if (page.type === "spread") {
      const spread = layoutSpread(c);
      if (spread) return spread;
    }
    return layoutFacing(c);
  }
  if (isUprightTablet(c.box)) return layoutStackedTablet(c, opts.artGive);
  return layoutStacked(c, opts.artGive);
}

/**
 * B-BOOK-26: where an overlay sits on the plate (compose.py: (x, y) is ALWAYS
 * the bottom edge; "center" only centres x — the worn helmet; "feet" puts the
 * feet-band centre on x). One definition for the screen (BookPage) and the
 * canvas twin (lib/shareCard "bookPage"), so the two cannot drift.
 */
export function overlayRect(o: { x: number; y: number; scale: number; aspect?: number; anchor?: "feet" | "center"; footX?: number }, plate: Rect): Rect {
  const h = o.scale * plate.h;
  const w = h * (o.aspect ?? 1);
  const x = plate.x + o.x * plate.w;
  const y = plate.y + o.y * plate.h;
  return { x: x - (o.anchor === "center" ? 0.5 : o.footX ?? 0.5) * w, y: y - h, w, h };
}

/** A rect as fractions of a frame (0..1 of its width / height). */
export interface FracRect { x: number; y: number; w: number; h: number }

/**
 * B-BOOK-26: a page's phone picture window, as FRACTIONS of that window — the
 * plate and the hero rect of the reader's own stacked layout (the same layout
 * object, the same inputs), so a thumbnail of any size (the shelf cover) shows
 * the picture the book opens on: the plate's 3:4 window with the child's own
 * hero composited where the book puts it. Scale-free (the stacked window is
 * 3:4 at every width).
 */
export function pageWindowFractions(page: Page, opts: Omit<LayoutOpts, "content"> = {}): { plate: FracRect; hero: (FracRect & { flip: boolean }) | null } {
  const l = computeBookPageLayout(page, { width: 300, height: 1200 }, "en", { ...opts, cover: false });
  const a = l.art;
  const f = (r: Rect): FracRect => ({ x: (r.x - a.x) / a.w, y: (r.y - a.y) / a.h, w: r.w / a.w, h: r.h / a.h });
  return { plate: f(l.plate), hero: l.hero ? { ...f(l.hero), flip: l.hero.flip } : null };
}

/** A repair item's hit area (`.bk-item`: 76 px, centred on its point). */
export const ITEM_HIT_PX = 76;

/** Wave 11: the centre of a repair item's hit area, moved inside the picture
 *  (`art`; `at` in the picture's own coordinates) by as little as needed that
 *  the whole area (and a pixel of slack for rounding) is in it — a keyboard
 *  focus then never scrolls the picture. `dx`/`dy` carry the ring back onto
 *  the item's own point. */
export function itemHitBox(at: { x: number; y: number }, art: { w: number; h: number }): { x: number; y: number; dx: number; dy: number } {
  const r = ITEM_HIT_PX / 2 + 1;
  const inside = (v: number, size: number) => (size < 2 * r ? size / 2 : Math.min(size - r, Math.max(r, v)));
  const x = inside(at.x, art.w);
  const y = inside(at.y, art.h);
  return { x, y, dx: at.x - x, dy: at.y - y };
}
