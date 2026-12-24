import type { Pt } from "./woolPhysics";

/** How yarn looks: a round strand with twisted plies and a little fuzz. Drawn on a canvas in
 *  board units, and only when a line changes. */
export interface YarnTone { deep: string; body: string; light: string }

/** Studio tokens, so the wool shares the makers' palette. */
export const YARN_TONES = [["teal-deep", "teal", "celadon"], ["violet", "bluebell", "lilac"], ["orange", "amber", "butter"], ["rose-deep", "rose", "blossom"]] as const;
export function yarnTone(from: Element, index: number): YarnTone {
  const style = getComputedStyle(from);
  const [deep, body, light] = YARN_TONES[index % YARN_TONES.length].map(name => style.getPropertyValue("--mk-" + name).trim());
  return { deep, body, light };
}

function trace(ctx: CanvasRenderingContext2D, line: readonly Pt[], drop = 0) {
  ctx.beginPath();
  line.forEach(([x, y], i) => i ? ctx.lineTo(x, y + drop) : ctx.moveTo(x, y + drop));
  ctx.stroke();
}

/** Walk the line at even steps, with the way it is heading. */
function walk(line: readonly Pt[], step: number, visit: (x: number, y: number, ux: number, uy: number, n: number) => void) {
  let need = step / 2, n = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    const size = Math.hypot(bx - ax, by - ay);
    if (!size) continue;
    const ux = (bx - ax) / size, uy = (by - ay) / size;
    let at = need;
    for (; at <= size; at += step) visit(ax + ux * at, ay + uy * at, ux, uy, n++);
    need = at - size;
  }
}

export function drawYarn(ctx: CanvasRenderingContext2D, line: readonly Pt[], tone: YarnTone, shade: string) {
  if (line.length < 2) return;
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [alpha, width, drop] of [[.05, 34, 13], [.07, 26, 11], [.08, 18, 9]]) { ctx.globalAlpha = alpha; ctx.strokeStyle = shade; ctx.lineWidth = width; trace(ctx, line, drop); }
  ctx.globalAlpha = 1;
  const wild = (n: number) => { const r = Math.sin(n * 12.9898) * 43758.5453; return r - Math.floor(r); };
  // Loose fibres first, so the strand sits on them.
  ctx.strokeStyle = tone.body; ctx.lineWidth = 1; ctx.globalAlpha = .5;
  ctx.beginPath();
  walk(line, 3.5, (x, y, ux, uy, n) => {
    const side = n % 2 ? 1 : -1, out = 11 + wild(n) * 5.5, along = (wild(n + .5) - .5) * 22;
    ctx.moveTo(x - uy * side * 7, y + ux * side * 7);
    ctx.quadraticCurveTo(x - uy * side * out, y + ux * side * out, x - uy * side * (out - 1) + ux * along, y + ux * side * (out - 1) + uy * along);
  });
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = tone.deep; ctx.lineWidth = 17; trace(ctx, line);
  // The twist: plump plies laid across the strand, each with its own light and its own fibres.
  walk(line, 13.5, (x, y, ux, uy) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(Math.atan2(uy, ux) - .82);
    const blob = (colour: string, alpha: number, dx: number, dy: number, rx: number, ry: number) => {
      ctx.globalAlpha = alpha; ctx.fillStyle = colour;
      ctx.beginPath(); ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    };
    blob(tone.deep, 1, 0, .8, 15.5, 6.6);
    blob(tone.body, 1, 0, 0, 15, 5.7);
    blob(tone.light, .3, 2, -1, 11.5, 3.7);
    blob(tone.light, .42, 4, -1.6, 7, 1.9);
    ctx.globalAlpha = .34; ctx.strokeStyle = tone.deep; ctx.lineWidth = .8;
    ctx.beginPath();
    for (const lane of [-2.6, .4, 3]) { ctx.moveTo(-11, lane + 1); ctx.quadraticCurveTo(0, lane - 1.2, 11, lane + .6); }
    ctx.stroke();
    ctx.restore();
  });
  // Round it off: a little daylight along the top, a little shade below.
  ctx.globalAlpha = .2; ctx.strokeStyle = tone.light; ctx.lineWidth = 5; trace(ctx, line, -5.5);
  ctx.globalAlpha = .2; ctx.strokeStyle = shade; ctx.lineWidth = 6; trace(ctx, line, 7);
  ctx.globalAlpha = 1;
}
